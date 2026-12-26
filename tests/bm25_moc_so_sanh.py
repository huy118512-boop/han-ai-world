"""BM25 mốc từ file Claude đã gửi, giữ để so điểm và đo trước/sau tối ưu.
Đầu vào: corpus đã tách từ, truy vấn; đầu ra: danh sách điểm BM25 gốc.
Chỉ dùng trong test/benchmark, không import vào backend thật.
"""
import math  # công thức IDF trong phiên bản mốc


class BM25DonBanDau:  # BM25 Okapi gọn, idf luôn dương để tránh điểm âm trên kho nhỏ
    def __init__(self, kho: list[list[str]], k1: float = 1.5, b: float = 0.75) -> None:  # kho = danh sách chunk đã tách từ
        self.k1, self.b = k1, b  # tham số BM25
        self.tf = [self._dem(t) for t in kho]  # tần suất từ trong từng chunk
        self.dl = [len(t) for t in kho]  # độ dài từng chunk
        self.avgdl = (sum(self.dl) / len(self.dl)) if self.dl else 1.0  # độ dài trung bình
        df: dict[str, int] = {}  # số chunk chứa mỗi từ
        for t in self.tf:  # duyệt chunk
            for tu in t:  # duyệt từ khác nhau
                df[tu] = df.get(tu, 0) + 1  # tăng df
        n = len(kho)  # số chunk
        self.idf = {tu: math.log((n - d + 0.5) / (d + 0.5) + 1.0) for tu, d in df.items()}  # idf luôn > 0

    @staticmethod  # hàm tĩnh: không cần self
    def _dem(tu: list[str]) -> dict[str, int]:  # đếm tần suất từ
        d: dict[str, int] = {}  # kết quả
        for x in tu:  # duyệt từ
            d[x] = d.get(x, 0) + 1  # tăng
        return d  # trả về

    def get_scores(self, truy_van: list[str]) -> list[float]:  # điểm BM25 của mọi chunk với truy vấn
        diem = [0.0] * len(self.tf)  # khởi tạo điểm 0
        for i, tf in enumerate(self.tf):  # từng chunk
            for tu in truy_van:  # từng từ truy vấn
                f = tf.get(tu)  # tần suất trong chunk
                if not f:  # không có
                    continue  # bỏ
                mau = f + self.k1 * (1 - self.b + self.b * self.dl[i] / self.avgdl)  # mẫu số BM25
                diem[i] += self.idf.get(tu, 0.0) * f * (self.k1 + 1) / mau  # cộng điểm
        return diem  # trả đủ điểm theo đúng thứ tự chunk để so với bản tối ưu, không tự cắt bớt kết quả
