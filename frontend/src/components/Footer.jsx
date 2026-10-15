
function Footer() {
  return (
    <footer id="contact" className="bg-slate-900 px-6 py-12 text-white">
      <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-3">
        <div>
          <h3 className="mb-3 text-xl font-bold">HotelBooking</h3>
          <p className="text-gray-300">
            Mang đến trải nghiệm nghỉ dưỡng tiện nghi và đáng nhớ.
          </p>
        </div>

        <div>
          <h3 className="mb-3 font-semibold">Liên kết</h3>
          <p>Trang chủ</p>
          <p>Phòng nghỉ</p>
          <p>Liên hệ</p>
        </div>

        <div>
          <h3 className="mb-3 font-semibold">Liên hệ</h3>
          <p>Chủ Doanh Nghiệp: Lê Thị Hà Vy</p>
          <p>Địa Chỉ: Phường An Phú Đông, Thành phố Hồ Chí Minh</p>
          <p>Email: nguyenlethien01250@gmail.com</p>
          <p>Điện thoại: +84 335 641 830</p>
        </div>
      </div>

      <div className="mx-auto mt-10 max-w-7xl border-t border-gray-700 pt-5 text-center text-sm text-gray-400">
        © 2026 HotelBooking. All rights reserved.
      </div>
    </footer>
  );
}

export default Footer;
