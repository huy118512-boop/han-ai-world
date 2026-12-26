# ============================================================
# SƠ ĐỒ HOẠT ĐỘNG - XỬ LÝ PHIÊN TƯƠNG TÁC TRỰC TIẾP (LIVE)
# ============================================================
#
#  ĐẦU VÀO:
#  - Sự kiện từ camera: vẫy tay, chỉ tay, gật đầu...
#  - Nội dung người dùng nói (transcript)
#  - Ngữ cảnh: cảnh vật, vật thể, cảm xúc, sự chú ý...
#                    |
#                    v
#  [FastAPI nhận request]
#                    |
#                    v
#  [Kiểm tra dữ liệu đầu vào bằng Pydantic]
#                    |
#                    v
#  [Xác thực tài khoản và session]
#                    |
#                    v
#  [LiveStore lưu trạng thái phiên]
#                    |
#          +---------+----------+
#          |                    |
#          v                    v
#    [Nhận sự kiện]       [Cập nhật ngữ cảnh]
#          |                    |
#          +---------+----------+
#                    |
#                    v
#          [Phân tích ý định người dùng]
#                    |
#                    v
#          [Hàm decide chọn hành động]
#                    |
#                    v
#  ĐẦU RA:
#  - interrupt_tts: ngắt giọng đọc
#  - capture_frame_and_vision: chụp ảnh để phân tích
#  - capture_roi_and_vision: phân tích vùng được chỉ
#  - repeat_last_reply: đọc lại câu trả lời
#  - continue_task: tiếp tục nhiệm vụ
#  - greet: chào người dùng
#  - wait: chờ tương tác tiếp theo
#
#  CƠ CHẾ BẢO VỆ:
#  - Khóa RLock để tránh nhiều luồng sửa dữ liệu cùng lúc.
#  - Kiểm tra chủ sở hữu session.
#  - Tự xóa session quá thời hạn 45 phút.
#  - Chỉ lưu tối đa 64 sự kiện gần nhất.
# ============================================================

from __future__ import annotations  # Cho phép sử dụng kiểu dữ liệu tham chiếu linh hoạt, kể cả kiểu được định nghĩa phía sau

from collections import deque  # Dùng hàng đợi hai đầu để lưu sự kiện gần nhất và tự bỏ sự kiện cũ khi đầy
import re  # Xử lý biểu thức chính quy, dùng để nhận diện từ khóa ngắt lời
import threading  # Hỗ trợ khóa dữ liệu khi nhiều luồng cùng truy cập
import time  # Lấy thời gian hiện tại và tính thời gian hết hạn session
import unicodedata  # Chuẩn hóa Unicode để xử lý văn bản tiếng Việt ổn định hơn
from typing import Any, Callable  # Any cho dữ liệu linh hoạt; Callable cho tham số nhận một hàm

from fastapi import APIRouter, HTTPException, Request  # Tạo API, xử lý HTTP và đọc thông tin request
from pydantic import BaseModel, Field  # Kiểm tra kiểu dữ liệu và giới hạn giá trị đầu vào


LIVE_EVENT_TYPES={  # Danh sách các sự kiện tương tác trực tiếp mà hệ thống chấp nhận
    'wave','nod','shake_head','thumbs_up','thumbs_down','point','stop','clap','shrug','hands_up','facepalm','hand_to_camera','beckon','unknown',  # Các hành động tay, đầu và cử chỉ cơ thể
    'face_present','face_lost','people_count','attention_camera','attention_away','speech_start','speech_end','user_interrupt','roi_locked','task_signal'  # Các sự kiện khuôn mặt, số người, sự chú ý, giọng nói và tín hiệu nhiệm vụ
}
STATE_TTL=45*60  # Thời gian tồn tại của trạng thái phiên là 45 phút, tính bằng giây
MAX_EVENTS=64  # Giới hạn 64 sự kiện gần nhất để tránh bộ nhớ tăng không kiểm soát
MAX_SESSION_ID=120  # Giới hạn chiều dài session_id tối đa 120 ký tự
# Từ ngắt lời phải đứng riêng như một từ; bỏ 'cho' ("giải cho tớ") và 'dung' ("nội dung") vì khớp nhầm.
STOP_RE=re.compile(r'(?<!\w)(?:khoan|đợi|doi|chờ|dừng|stop)(?!\w)',re.IGNORECASE)  # Nhận diện từ ngắt lời độc lập; tránh nhận nhầm từ nằm bên trong từ khác


class LiveEventRequest(BaseModel):  # Mẫu dữ liệu kiểm tra request gửi một sự kiện từ camera hoặc tương tác
    session_id:str=Field(min_length=8,max_length=MAX_SESSION_ID)  # Mã phiên bắt buộc dài từ 8 đến tối đa 120 ký tự
    event_type:str=Field(min_length=1,max_length=40)  # Tên sự kiện không được để trống và tối đa 40 ký tự
    confidence:float=Field(default=0,ge=0,le=1)  # Độ tin cậy từ 0 đến 1; mặc định bằng 0
    duration_ms:int=Field(default=0,ge=0,le=20000)  # Thời lượng sự kiện tính bằng mili giây, tối đa 20.000 ms
    hand:str=Field(default='',max_length=16)  # Bàn tay thực hiện hành động, mặc định để trống
    source:str=Field(default='local',max_length=24)  # Nguồn phát hiện sự kiện, mặc định là local
    ts:float|None=None  # Thời điểm xảy ra sự kiện; None nghĩa là chưa cung cấp
    x:float|None=Field(default=None,ge=0,le=1)  # Tọa độ ngang chuẩn hóa trong khoảng 0 đến 1
    y:float|None=Field(default=None,ge=0,le=1)  # Tọa độ dọc chuẩn hóa trong khoảng 0 đến 1
    roi:dict[str,float]|None=None  # Vùng quan tâm (Region of Interest), lưu tọa độ và kích thước vùng
    detail:dict[str,Any]=Field(default_factory=dict)  # Thông tin bổ sung; tạo dict riêng cho từng request, tránh dùng chung dữ liệu


class LiveContextRequest(BaseModel):  # Mẫu dữ liệu nhận toàn bộ ngữ cảnh tương tác hiện tại của người dùng
    session_id:str=Field(min_length=8,max_length=MAX_SESSION_ID)  # Mã phiên để biết thông tin thuộc người dùng nào
    transcript:str=Field(default='',max_length=1600)  # Nội dung lời nói đã nhận diện, tối đa 1.600 ký tự
    speech_state:str=Field(default='idle',max_length=24)  # Trạng thái giọng nói: mặc định idle nghĩa là đang rảnh
    intent:str=Field(default='',max_length=80)  # Ý định người dùng; để trống thì hệ thống tự suy luận
    task:str=Field(default='',max_length=120)  # Nhiệm vụ hiện tại mà Hân đang thực hiện
    scene:str=Field(default='',max_length=500)  # Mô tả cảnh vật mà hệ thống nhận biết được
    object_hint:str=Field(default='',max_length=160)  # Gợi ý về vật thể đang được quan tâm
    affect_state:str=Field(default='unknown',max_length=40)  # Trạng thái cảm xúc ước lượng; mặc định chưa xác định
    affect_confidence:float=Field(default=0,ge=0,le=1)  # Độ tin cậy của kết quả cảm xúc, trong khoảng 0 đến 1
    roi:dict[str,float]|None=None  # Vùng hình ảnh đang được người dùng quan tâm
    attention:str=Field(default='unknown',max_length=40)  # Hướng chú ý: nhìn camera, nhìn nơi khác hoặc chưa xác định
    perception_fps:float=Field(default=0,ge=0,le=60)  # Tốc độ xử lý nhận thức hình ảnh, tối đa 60 FPS
    vision_confidence:float=Field(default=0,ge=0,le=1)  # Độ tin cậy của kết quả nhận diện hình ảnh
    ocr_confidence:float=Field(default=0,ge=0,le=1)  # Độ tin cậy của kết quả nhận dạng chữ trong ảnh
    task_confidence:float=Field(default=0,ge=0,le=1)  # Độ tin cậy của việc xác định nhiệm vụ
    last_action:str=Field(default='',max_length=120)  # Hành động gần nhất hệ thống đã thực hiện
    last_han_reply:str=Field(default='',max_length=1600)  # Câu trả lời gần nhất của Hân để hỗ trợ đọc lại
    people_count:int=Field(default=0,ge=0,le=20)  # Số người được nhận diện, giới hạn từ 0 đến 20


class LiveDecisionRequest(BaseModel):  # Mẫu dữ liệu gửi yêu cầu để hệ thống quyết định hành động tiếp theo
    session_id:str=Field(min_length=8,max_length=MAX_SESSION_ID)  # Mã phiên cần lấy trạng thái để xử lý
    explicit_request:str=Field(default='',max_length=600)  # Yêu cầu rõ ràng của người dùng, tối đa 600 ký tự
    current_transcript:str=Field(default='',max_length=600)  # Câu nói mới nhất, được ưu tiên khi xác định ý định


class LiveState:  # Lớp lưu toàn bộ trạng thái của một phiên tương tác trực tiếp
    def __init__(self,session_id,owner):  # Khởi tạo phiên mới với mã phiên và chủ sở hữu
        self.session_id=session_id;self.owner=owner;self.updated_at=time.time();self.speech_state='idle';self.transcript='';self.intent='';self.task='';self.scene='';self.object_hint='';self.affect_state='unknown';self.affect_confidence=0;self.attention='unknown';self.roi=None;self.perception_fps=0;self.vision_confidence=0;self.ocr_confidence=0;self.task_confidence=0;self.last_action='';self.last_action_at=0;self.last_han_reply='';self.recent_events=deque(maxlen=MAX_EVENTS);self.people_count=0  # Khởi tạo các thông tin phiên: người sở hữu, thời gian cập nhật, nội dung, cảm xúc, vùng quan tâm, hành động và lịch sử sự kiện
    def snapshot(self):  # Tạo bản chụp trạng thái hiện tại để trả về API mà không trả trực tiếp đối tượng LiveState
        return {'session_id':self.session_id,'updated_at':self.updated_at,'speech_state':self.speech_state,'transcript':self.transcript,'intent':self.intent,'task':self.task,'scene':self.scene,'object_hint':self.object_hint,'affect_state':self.affect_state,'affect_confidence':round(self.affect_confidence,3),'attention':self.attention,'roi':self.roi,'perception_fps':round(self.perception_fps,1),'confidence':{'vision':round(self.vision_confidence,3),'ocr':round(self.ocr_confidence,3),'task':round(self.task_confidence,3)},'last_action':self.last_action,'last_action_at':self.last_action_at,'last_han_reply':self.last_han_reply,'people_count':self.people_count,'recent_events':list(self.recent_events)}  # Đóng gói trạng thái thành dict; làm tròn độ tin cậy và chuyển deque thành list để dễ trả dữ liệu JSON


class LiveStore:  # Kho quản lý trạng thái của tất cả các phiên tương tác đang hoạt động
    def __init__(self):self.lock=threading.RLock();self.states={}  # Tạo khóa RLock để bảo vệ dữ liệu và dict để lưu các session theo session_id
    def cleanup(self):  # Xóa các phiên đã hết thời gian tồn tại
        now=time.time();dead=[k for k,v in self.states.items() if now-v.updated_at>STATE_TTL]  # Lấy thời gian hiện tại và tìm các session đã không cập nhật quá 45 phút
        for k in dead:self.states.pop(k,None)  # Xóa từng session hết hạn; None giúp không lỗi nếu khóa đã bị xóa
    def get(self,session_id,owner):  # Lấy phiên hiện có hoặc tạo phiên mới nếu chưa tồn tại
        with self.lock:  # Khóa vùng thao tác để các luồng không sửa dict cùng lúc
            self.cleanup();state=self.states.get(session_id)  # Dọn phiên hết hạn trước, sau đó tìm session theo mã
            if state is None: state=LiveState(session_id,owner);self.states[session_id]=state  # Nếu chưa có thì khởi tạo trạng thái mới và lưu vào kho
            elif state.owner!=owner: raise PermissionError('Live session không thuộc tài khoản hiện tại.')  # Nếu session thuộc tài khoản khác thì từ chối truy cập để bảo vệ dữ liệu
            state.updated_at=time.time();return state  # Cập nhật thời gian hoạt động và trả trạng thái phiên

    def clear(self,session_id,owner):  # Xóa một phiên theo mã session nếu người gọi là chủ sở hữu
        with self.lock:  # Đảm bảo không có luồng khác đang thay đổi kho trạng thái
            state=self.states.get(session_id)  # Tìm phiên cần xóa
            if state and state.owner==owner:self.states.pop(session_id,None)  # Chỉ xóa khi phiên tồn tại và đúng chủ sở hữu
STORE=LiveStore()  # Tạo kho trạng thái dùng chung cho toàn bộ API Live


def sanitize_roi(roi):  # Chuẩn hóa vùng ROI để tọa độ không vượt khỏi kích thước ảnh
    out={k:max(0,min(1,float(roi.get(k,0)))) for k in ('x','y','w','h')}  # Lấy x, y, w, h; ép thành số và giới hạn từng giá trị trong khoảng 0..1
    out['w']=min(out['w'],1-out['x']);out['h']=min(out['h'],1-out['y']);return out  # Giới hạn chiều rộng và chiều cao để vùng ROI không tràn khỏi mép ảnh rồi trả kết quả


# Lý do: chuẩn hóa Unicode và chữ thường trước khi so từ khóa; không so trực tiếp chuỗi thô vì tiếng Việt có thể có cách mã hóa dấu khác nhau.
def infer_intent(text,has_roi=False):  # Suy luận ý định người dùng dựa trên câu nói và việc có vùng ROI hay không
    q=' '.join(unicodedata.normalize('NFC',str(text or '')).lower().split())  # Chuẩn hóa Unicode NFC, đổi chữ thường và gom khoảng trắng thừa
    if not q:return ''  # Nếu không có nội dung thì trả chuỗi rỗng, không đoán ý định
    if STOP_RE.search(q):return 'interrupt'  # Nếu câu có từ ngắt lời hợp lệ thì ưu tiên ý định interrupt
    if any(x in q for x in ('giải','giai','bài này','bai nay','câu này','cau nay','bài tập','bai tap','bài toán','bai toan','làm bài','lam bai','làm câu','lam cau','đáp án','dap an')):return 'exercise_help'  # Nếu có từ khóa bài tập/đáp án thì xác định người dùng cần trợ giúp bài tập
    if has_roi and any(x in q for x in ('này','nay','đây','day')):return 'point_reference'  # Nếu có vùng ROI và người dùng nói "này/đây" thì hiểu là đang chỉ vào một vật hoặc vị trí
    if 'tiếp' in q or 'tiep' in q:return 'continue_task'  # Nếu người dùng nói tiếp thì yêu cầu tiếp tục nhiệm vụ trước
    if 'nói lại' in q or 'noi lai' in q:return 'repeat_last'  # Nếu người dùng yêu cầu nói lại thì chọn hành động đọc lại câu trả lời
    return 'conversation'  # Không khớp luật nào thì mặc định xem là hội thoại thông thường


# Lý do: dùng khóa để cập nhật trạng thái theo từng sự kiện một cách an toàn; không sửa dữ liệu đồng thời vì có thể làm mất hoặc ghi đè sự kiện.
def add_event(payload,owner):  # Nhận một sự kiện mới và cập nhật vào trạng thái phiên
    with STORE.lock:  # Khóa kho trạng thái trong suốt quá trình cập nhật
        state=STORE.get(payload.session_id,owner);typ=payload.event_type.lower().strip();typ=typ if typ in LIVE_EVENT_TYPES else 'unknown';event={'type':typ,'confidence':round(payload.confidence,3),'duration_ms':payload.duration_ms,'hand':payload.hand,'source':payload.source,'ts':payload.ts or time.time()}  # Lấy session đúng chủ, chuẩn hóa loại sự kiện, đổi loại không hỗ trợ thành unknown và tạo dict chứa thông tin sự kiện
        if payload.x is not None:event['x']=payload.x  # Chỉ lưu tọa độ ngang nếu dữ liệu thực sự được gửi
        if payload.y is not None:event['y']=payload.y  # Chỉ lưu tọa độ dọc nếu dữ liệu thực sự được gửi
        if payload.roi:event['roi']=sanitize_roi(payload.roi)  # Nếu có vùng ROI thì chuẩn hóa trước khi lưu
        if payload.detail:event['detail']={k:v for k,v in payload.detail.items() if isinstance(v,(str,int,float,bool))}  # Chỉ giữ các giá trị đơn giản để tránh lưu dữ liệu lồng nhau/phức tạp không cần thiết
        if typ=='point' and event.get('roi'):state.roi=event['roi']  # Khi người dùng chỉ tay và có ROI thì cập nhật vùng đang được quan tâm
        if typ=='attention_camera':state.attention='camera'  # Ghi nhận người dùng đang chú ý vào camera
        if typ=='attention_away':state.attention='away'  # Ghi nhận người dùng đang nhìn đi nơi khác
        if typ=='people_count':  # Nếu sự kiện là nhận diện số người thì cập nhật số lượng
            try:state.people_count=max(0,min(20,int(event.get('detail',{}).get('count',0))))  # Lấy số người từ detail, ép sang số nguyên và giới hạn từ 0 đến 20
            except (TypeError,ValueError):pass  # Nếu dữ liệu số người không hợp lệ thì bỏ qua, không làm dừng xử lý sự kiện
        if typ=='user_interrupt':state.last_action='interrupt_tts';state.last_action_at=time.time()  # Nếu người dùng ngắt lời thì ghi nhận hành động ngắt TTS và thời điểm xảy ra
        state.recent_events.append(event);state.updated_at=time.time();return state.snapshot()  # Thêm sự kiện vào lịch sử, cập nhật thời gian rồi trả bản chụp trạng thái


# Lý do: tách cập nhật ngữ cảnh khỏi xử lý sự kiện camera để mỗi loại dữ liệu có endpoint riêng, dễ quản lý và kiểm tra lỗi.
def update_context(payload,owner):  # Nhận thông tin ngữ cảnh mới và cập nhật toàn bộ trạng thái phiên
    with STORE.lock:  # Khóa dữ liệu để tránh nhiều request ghi đè lẫn nhau
        state=STORE.get(payload.session_id,owner);state.transcript=payload.transcript.strip()[-1600:];state.speech_state=payload.speech_state;state.intent=payload.intent or infer_intent(payload.transcript,bool(payload.roi));state.task=payload.task;state.scene=payload.scene[-500:];state.object_hint=payload.object_hint;state.affect_state=payload.affect_state;state.affect_confidence=payload.affect_confidence;state.attention=payload.attention;state.perception_fps=payload.perception_fps;state.vision_confidence=payload.vision_confidence;state.ocr_confidence=payload.ocr_confidence;state.task_confidence=payload.task_confidence;state.people_count=payload.people_count  # Lấy đúng session, cập nhật lời nói, trạng thái giọng, ý định, nhiệm vụ, cảnh, vật thể, cảm xúc, sự chú ý, FPS, độ tin cậy và số người
        state.roi=sanitize_roi(payload.roi) if payload.roi else None  # Có ROI thì chuẩn hóa và lưu; không có thì xóa ROI cũ để tránh dùng nhầm
        if payload.last_action:state.last_action=payload.last_action;state.last_action_at=time.time()  # Nếu có hành động mới thì lưu tên hành động và thời điểm cập nhật
        if payload.last_han_reply:state.last_han_reply=payload.last_han_reply[-1600:]  # Lưu tối đa 1.600 ký tự cuối của câu trả lời gần nhất
        state.updated_at=time.time();return state.snapshot()  # Cập nhật thời điểm hoạt động và trả toàn bộ trạng thái hiện tại


# Lý do: ưu tiên ngắt lời trước các hành động khác; sau đó mới xét bài tập, đọc lại, tiếp tục và chào hỏi theo mức ưu tiên.
def decide(state,text=''):  # Ra quyết định hành động dựa trên trạng thái phiên và câu người dùng vừa nói
    q=text or state.transcript  # câu vừa nói (client gửi kèm) luôn mới hơn transcript đã lưu
    intent=infer_intent(q,bool(state.roi))  # Phân tích ý định từ câu nói; đồng thời kiểm tra có vùng ROI hay không
    if intent=='interrupt':return {'action':'interrupt_tts','priority':100}  # Ưu tiên cao nhất: dừng giọng đọc ngay khi người dùng ngắt lời
    if intent=='exercise_help':return {'action':'capture_roi_and_vision' if state.roi else 'capture_frame_and_vision','priority':90,'roi':state.roi}  # Cần trợ giúp bài tập: có ROI thì phân tích vùng được chỉ, không có thì phân tích toàn khung hình
    if intent=='repeat_last' and state.last_han_reply:return {'action':'repeat_last_reply','priority':65}  # Nếu có yêu cầu nói lại và đã có câu trả lời cũ thì phát lại câu đó
    if intent=='continue_task' and state.task:return {'action':'continue_task','priority':70,'task':state.task}  # Nếu người dùng muốn tiếp tục và đang có nhiệm vụ thì trả về nhiệm vụ đó
    if any(e.get('type')=='wave' and time.time()-e.get('ts',0)<5 for e in state.recent_events):return {'action':'greet','priority':50}  # Nếu có sự kiện vẫy tay trong 5 giây gần nhất thì chọn hành động chào
    return {'action':'wait','priority':0}  # Không có điều kiện nào phù hợp thì chờ tương tác tiếp theo


def live_context_text(session_id,owner):  # Lấy ngữ cảnh phiên và chuyển nó thành chuỗi văn bản dễ đưa cho thành phần AI khác
    return json_context(STORE.get(session_id,owner).snapshot())  # Lấy trạng thái đúng chủ sở hữu, tạo snapshot rồi định dạng thành chuỗi


def json_context(state):  # Chuyển dữ liệu trạng thái thành đoạn văn bản tóm tắt ngữ cảnh
    events=', '.join(f"{e.get('type')}({e.get('confidence',0):.2f})" for e in state.get('recent_events',[])[-10:]);return ' | '.join([f"intent={state.get('intent') or 'unknown'}",f"task={state.get('task') or 'unknown'}",f"scene={state.get('scene') or 'unknown'}",f"attention={state.get('attention') or 'unknown'}",f"roi={state.get('roi') or 'none'}",f"affect_estimated={state.get('affect_state')} conf={state.get('affect_confidence',0):.2f}",f"people={state.get('people_count',0)}",f"confidence={state.get('confidence')}",f"recent_events={events or 'none'}"])  # Lấy tối đa 10 sự kiện gần nhất, định dạng độ tin cậy 2 chữ số thập phân rồi ghép các thông tin thành một chuỗi có dấu | ngăn cách


# Lý do: dùng APIRouter để gom endpoint Live vào một nhóm riêng; không khai báo trực tiếp lên ứng dụng chính vì dễ quản lý và tái sử dụng hơn.
def create_live_router(require_account:Callable[...,Any]):  # Tạo nhóm API Live; nhận hàm xác thực tài khoản từ ứng dụng chính
    router=APIRouter(prefix='/api/live',tags=['live'])  # Tạo router có tiền tố /api/live và nhóm hiển thị là live
    def auth(request,consume_question=False):return require_account(request,consume_question=consume_question)[0]  # Gọi hàm xác thực được truyền vào và lấy thông tin chủ tài khoản ở phần tử đầu tiên
    @router.post('/event')  # Đăng ký endpoint POST /api/live/event để nhận sự kiện camera/tương tác
    async def event(payload:LiveEventRequest,request:Request):  # Hàm xử lý request sự kiện; FastAPI tự kiểm tra payload theo LiveEventRequest
        owner=auth(request)  # Xác thực người dùng trước khi cho phép cập nhật session
        try:return {'ok':True,'state':add_event(payload,owner)}  # Thêm sự kiện và trả kết quả thành công kèm trạng thái mới
        except PermissionError as e:raise HTTPException(403,str(e))  # Nếu session không thuộc người dùng thì trả HTTP 403 Forbidden
    @router.post('/context')  # Đăng ký endpoint POST /api/live/context để cập nhật ngữ cảnh
    async def context(payload:LiveContextRequest,request:Request):  # Hàm tiếp nhận nội dung lời nói, cảnh vật và trạng thái nhận thức
        owner=auth(request)  # Kiểm tra tài khoản đang gọi API
        try:return {'ok':True,'state':update_context(payload,owner)}  # Cập nhật thông tin phiên và trả trạng thái mới
        except PermissionError as e:raise HTTPException(403,str(e))  # Trả lỗi 403 nếu phiên thuộc tài khoản khác
    @router.post('/decide')  # Đăng ký endpoint POST /api/live/decide để yêu cầu hệ thống chọn hành động
    async def decision(payload:LiveDecisionRequest,request:Request):  # Nhận câu nói hiện tại hoặc yêu cầu rõ ràng từ người dùng
        owner=auth(request)  # Xác thực tài khoản trước khi đọc trạng thái
        try:state=STORE.get(payload.session_id,owner)  # Lấy trạng thái phiên đúng chủ sở hữu
        except PermissionError as e:raise HTTPException(403,str(e))  # Nếu không có quyền truy cập thì trả HTTP 403
        d=decide(state,payload.current_transcript or payload.explicit_request);state.last_action=d.get('action','wait');state.last_action_at=time.time();return {'ok':True,'decision':d,'state':state.snapshot()}  # Chọn hành động, lưu hành động và thời điểm, sau đó trả quyết định cùng snapshot
    @router.get('/state')  # Đăng ký endpoint GET /api/live/state để lấy trạng thái phiên
    async def state(session_id:str,request:Request):  # Nhận session_id qua query parameter và thông tin request
        owner=auth(request)  # Xác thực tài khoản gọi API
        try:return {'ok':True,'state':STORE.get(session_id,owner).snapshot()}  # Lấy trạng thái và trả bản chụp nếu tài khoản có quyền
        except PermissionError as e:raise HTTPException(403,str(e))  # Trả HTTP 403 nếu phiên thuộc người khác
    @router.post('/reset')  # Đăng ký endpoint POST /api/live/reset để xóa trạng thái một phiên
    async def reset(payload:dict[str,Any],request:Request):  # Nhận dữ liệu dạng dict, trong đó có session_id cần xóa
        owner=auth(request);STORE.clear(str(payload.get('session_id') or ''),owner);return {'ok':True}  # Xác thực, lấy session_id hoặc chuỗi rỗng, xóa phiên nếu đúng chủ và trả kết quả
    @router.get('/health')  # Đăng ký endpoint GET /api/live/health để kiểm tra dịch vụ còn hoạt động không
    async def health():return {'ok':True,'version':'5.1.0','engine':'ambient-live-agent','event_types':sorted(LIVE_EVENT_TYPES),'state_ttl_seconds':STATE_TTL,'max_events':MAX_EVENTS}  # Trả trạng thái sống, phiên bản, tên engine, loại sự kiện và các giới hạn cấu hình
    return router  # Trả router để ứng dụng FastAPI chính gắn nhóm API Live vào hệ thống