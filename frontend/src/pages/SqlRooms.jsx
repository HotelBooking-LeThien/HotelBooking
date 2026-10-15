
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getRoomTypes } from "../services/api";
import {
  BedDouble,
  Users,
  RefreshCw,
  Database
} from "lucide-react";

function SqlRooms() {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadRooms() {
      try {
        setLoading(true);
        setError("");

        const data = await getRoomTypes({
          signal: controller.signal
        });

        if (!controller.signal.aborted) {
          setRooms(data);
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

    loadRooms();

    return () => controller.abort();
  }, [reloadKey]);

  if (loading) {
    return (
      <main className="mx-auto min-h-[65vh] max-w-7xl px-6 py-14">
        <h1 className="text-3xl font-bold">
          Danh sách phòng nghỉ
        </h1>
        <p className="mt-8 text-gray-500">
          Đang tải dữ liệu từ SQL Server...
        </p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="mx-auto min-h-[65vh] max-w-7xl px-6 py-14">
        <h1 className="text-3xl font-bold">
          Không tải được danh sách phòng
        </h1>

        <p className="mt-5 rounded-lg bg-red-50 p-4 text-red-700">
          {error}
        </p>

        <button
          onClick={() => setReloadKey(k => k + 1)}
          className="mt-5 flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-3 font-semibold"
        >
          <RefreshCw size={18} />
          Thử lại
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-[65vh] max-w-7xl px-6 py-14">
      <div className="mb-8">
        <div className="mb-3 flex items-center gap-2 text-sm font-medium text-emerald-700">
          <Database size={17} />
          Dữ liệu từ SQL Server
        </div>

        <h1 className="text-3xl font-bold">
          Danh sách phòng nghỉ
        </h1>

        <p className="mt-3 text-gray-500">
          Khám phá các loại phòng hiện có trong khách sạn.
        </p>
      </div>

      <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-3">
        {rooms.map(room => (
          <article
            key={room.id}
            className="overflow-hidden rounded-xl bg-white shadow-md"
          >
            {room.image ? (
              <img
                src={room.image}
                alt={room.name}
                className="h-56 w-full object-cover"
              />
            ) : (
              <div className="flex h-56 items-center justify-center bg-slate-200">
                <BedDouble size={54} className="text-slate-400" />
              </div>
            )}

            <div className="p-6">
              <h2 className="text-xl font-bold">
                {room.name}
              </h2>

              <div className="mt-4 flex flex-wrap gap-4 text-gray-500">
                <span className="flex items-center gap-2">
                  <BedDouble size={18} />
                  {room.size} m²
                </span>

                <span className="flex items-center gap-2">
                  <Users size={18} />
                  {room.capacity} khách
                </span>
              </div>

              <p className="mt-5 text-2xl font-bold text-amber-600">
                {Number(room.price).toLocaleString("vi-VN")}đ
                <span className="ml-1 text-sm font-normal text-gray-500">
                  / đêm
                </span>
              </p>

              <Link
                to={`/rooms-sql/${room.id}`}
                className="mt-6 block rounded-lg bg-slate-900 p-3 text-center font-semibold text-white hover:bg-slate-700"
              >
                Xem chi tiết
              </Link>
            </div>
          </article>
        ))}
      </div>

      {rooms.length === 0 && (
        <div className="rounded-xl bg-white p-10 text-center text-gray-500">
          Cơ sở dữ liệu chưa có loại phòng nào.
        </div>
      )}
    </main>
  );
}

export default SqlRooms;
