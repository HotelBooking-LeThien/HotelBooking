
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  BedDouble,
  Users,
  ArrowLeft,
  Database,
  AlertCircle
} from "lucide-react";

import { getRoomTypeById } from "../services/api";

function SqlRoomDetail() {
  const { id } = useParams();

  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadRoom() {
      try {
        setLoading(true);
        setError("");
        setRoom(null);

        const data = await getRoomTypeById(id, {
          signal: controller.signal
        });

        if (!controller.signal.aborted) {
          setRoom(data);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadRoom();

    return () => controller.abort();
  }, [id]);

  if (loading) {
    return (
      <main className="mx-auto min-h-[65vh] max-w-6xl px-6 py-14">
        Đang tải thông tin loại phòng...
      </main>
    );
  }

  if (error || !room) {
    return (
      <main className="mx-auto min-h-[65vh] max-w-6xl px-6 py-14">
        <h1 className="text-2xl font-bold">
          Không tìm thấy thông tin loại phòng
        </h1>

        <p className="mt-4 text-red-600">
          {error || "Loại phòng không tồn tại."}
        </p>

        <Link
          to="/rooms-sql"
          className="mt-5 inline-block text-amber-600"
        >
          Quay lại danh sách
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-14">
      <Link
        to="/rooms-sql"
        className="mb-8 inline-flex items-center gap-2 text-gray-600 hover:text-amber-600"
      >
        <ArrowLeft size={18} />
        Quay lại danh sách
      </Link>

      <div className="grid gap-10 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {room.image && (
            <img
              src={room.image}
              alt={room.name}
              className="h-96 w-full rounded-2xl object-cover"
            />
          )}

          <div className="mt-8 flex items-center gap-2 text-sm font-medium text-emerald-700">
            <Database size={18} />
            Dữ liệu trực tiếp từ SQL Server
          </div>

          <h1 className="mt-3 text-3xl font-bold">
            {room.name}
          </h1>

          <div className="mt-6 flex flex-wrap gap-6 text-gray-600">
            <span className="flex items-center gap-2">
              <BedDouble size={20} />
              {room.size} m²
            </span>

            <span className="flex items-center gap-2">
              <Users size={20} />
              Tối đa {room.capacity} khách
            </span>
          </div>

          <h2 className="mt-10 text-xl font-bold">
            Giới thiệu loại phòng
          </h2>

          <p className="mt-4 leading-8 text-gray-600">
            {room.description || "Chưa có mô tả loại phòng."}
          </p>
        </div>

        <aside className="h-fit rounded-xl bg-white p-7 shadow-md">
          <h2 className="text-lg font-semibold">
            Giá phòng
          </h2>

          <p className="mt-4 text-3xl font-bold text-amber-600">
            {Number(room.price).toLocaleString("vi-VN")}đ
          </p>

          <p className="mt-2 text-sm text-gray-500">
            Giá tham khảo cho một đêm
          </p>

          <Link
  to={`/booking/${id}`}
  className="block w-full rounded-lg bg-amber-500 px-4 py-4 text-center font-bold text-slate-900 transition hover:bg-amber-400"
>
  Đặt phòng ngay
</Link>
        </aside>
      </div>
    </main>
  );
}

export default SqlRoomDetail;
