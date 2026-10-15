
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  BedDouble,
  Eye,
  Wrench,
  CheckCircle2
} from "lucide-react";

import {
  getAdminToken,
  clearAdminToken,
  getRoomInventorySummary,
  getInventoryRooms,
  createRoomTypeWithQuantity,
  updateRoomType,
  deleteRoomType,
  addPhysicalRooms,
  setPhysicalRoomStatus,
  deletePhysicalInventoryRoom
} from "../services/api";

const blankForm = {
  name: "",
  price: "",
  capacity: "2",
  size: "25",
  quantity: "1",
  image: "",
  description: ""
};

export default function AdminRooms() {
  const navigate = useNavigate();

  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ ...blankForm });

  const [selectedType, setSelectedType] = useState(null);
  const [physicalRooms, setPhysicalRooms] = useState([]);
  const [quantityToAdd, setQuantityToAdd] = useState("1");

  function checkError(err) {
    if (err.status === 401 || err.status === 403) {
      clearAdminToken();
      navigate("/admin/login", { replace: true });
      return;
    }

    setError(err.message);
  }

  async function loadTypes() {
    const data = await getRoomInventorySummary(
      getAdminToken()
    );
    setTypes(data);
    return data;
  }

  useEffect(() => {
    let mounted = true;

    getRoomInventorySummary(getAdminToken())
      .then(data => {
        if (mounted) setTypes(data);
      })
      .catch(err => {
        if (mounted) checkError(err);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  async function refresh() {
    setError("");
    setLoading(true);

    try {
      await loadTypes();

      if (selectedType) {
        const rooms = await getInventoryRooms(
          selectedType.id,
          getAdminToken()
        );
        setPhysicalRooms(rooms);
      }
    } catch (err) {
      checkError(err);
    } finally {
      setLoading(false);
    }
  }

  function startCreate() {
    setEditingId(null);
    setForm({ ...blankForm });
    setShowForm(true);
    setError("");
    setMessage("");
  }

  function startEdit(type) {
    setEditingId(type.id);

    setForm({
      name: type.name,
      price: String(type.price),
      capacity: String(type.capacity),
      size: String(type.size),
      quantity: String(type.totalRooms),
      image: type.image || "",
      description: type.description || ""
    });

    setShowForm(true);
    setError("");
    setMessage("");
  }

  function cancelForm() {
    setShowForm(false);
    setEditingId(null);
  }

  function setField(key, value) {
    setForm(previous => ({
      ...previous,
      [key]: value
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();

    const data = {
      name: form.name.trim(),
      price: Number(form.price),
      capacity: Number(form.capacity),
      size: Number(form.size),
      image: form.image.trim() || null,
      description: form.description.trim() || null
    };

    const quantity = Number(form.quantity);

    if (
      data.name.length < 2 ||
      !Number.isFinite(data.price) ||
      data.price <= 0 ||
      !Number.isInteger(data.capacity) ||
      data.capacity < 1 ||
      !Number.isInteger(data.size) ||
      data.size < 1
    ) {
      setError("Vui lòng kiểm tra thông tin loại phòng.");
      return;
    }

    if (
      editingId === null &&
      (!Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 200)
    ) {
      setError("Số lượng phải từ 1 đến 200.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const token = getAdminToken();

      if (editingId === null) {
        await createRoomTypeWithQuantity(
          { ...data, quantity },
          token
        );

        setMessage(
          `Đã tạo loại phòng và ${quantity} phòng vật lý.`
        );
      } else {
        await updateRoomType(editingId, data, token);

        setMessage("Đã cập nhật thông tin loại phòng.");
      }

      cancelForm();
      await loadTypes();
    } catch (err) {
      checkError(err);
    } finally {
      setBusy(false);
    }
  }

  async function openInventory(type) {
    setError("");
    setMessage("");

    if (selectedType?.id === type.id) {
      setSelectedType(null);
      setPhysicalRooms([]);
      return;
    }

    try {
      const rooms = await getInventoryRooms(
        type.id,
        getAdminToken()
      );

      setPhysicalRooms(rooms);
      setSelectedType(type);
      setQuantityToAdd("1");
    } catch (err) {
      checkError(err);
    }
  }

  async function handleAddQuantity(e) {
    e.preventDefault();

    if (!selectedType) return;

    const amount = Number(quantityToAdd);

    if (
      !Number.isInteger(amount) ||
      amount < 1 ||
      amount > 200
    ) {
      setError("Số lượng thêm phải từ 1 đến 200.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await addPhysicalRooms(
        selectedType.id,
        amount,
        getAdminToken()
      );

      const rooms = await getInventoryRooms(
        selectedType.id,
        getAdminToken()
      );

      setPhysicalRooms(rooms);
      await loadTypes();

      setMessage(`Đã bổ sung ${amount} phòng.`);
      setQuantityToAdd("1");
    } catch (err) {
      checkError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleStatus(room) {
    const next =
      room.status === "Available"
        ? "Maintenance"
        : "Available";

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await setPhysicalRoomStatus(
        room.id,
        next,
        getAdminToken()
      );

      setPhysicalRooms(previous =>
        previous.map(item =>
          item.id === room.id
            ? { ...item, status: next }
            : item
        )
      );

      await loadTypes();
      setMessage("Đã cập nhật trạng thái phòng.");
    } catch (err) {
      checkError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePhysical(room) {
    const ok = window.confirm(
      `Xóa phòng ${room.roomNumber}?\n` +
      "Chỉ nên xóa phòng không có lịch sử đặt."
    );

    if (!ok) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await deletePhysicalInventoryRoom(
        room.id,
        getAdminToken()
      );

      setPhysicalRooms(previous =>
        previous.filter(item => item.id !== room.id)
      );

      await loadTypes();
      setMessage("Đã xóa phòng vật lý.");
    } catch (err) {
      checkError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteType(type) {
    if (type.totalRooms > 0) {
      setError(
        "Loại phòng còn phòng vật lý. " +
        "Hãy xử lý danh sách phòng trước."
      );
      return;
    }

    const ok = window.confirm(
      `Bạn muốn xóa loại phòng "${type.name}"?`
    );

    if (!ok) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await deleteRoomType(type.id, getAdminToken());
      await loadTypes();

      if (selectedType?.id === type.id) {
        setSelectedType(null);
        setPhysicalRooms([]);
      }

      setMessage("Đã xóa loại phòng.");
    } catch (err) {
      checkError(err);
    } finally {
      setBusy(false);
    }
  }

  const totalRooms = types.reduce(
    (sum, type) => sum + type.totalRooms, 0
  );

  const usableRooms = types.reduce(
    (sum, type) => sum + type.usableRooms, 0
  );

  const money = value =>
    Number(value).toLocaleString("vi-VN") + "đ";

  return (
    <main className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">
            Quản lý số lượng phòng
          </h1>
          <p className="mt-2 text-gray-500">
            Loại phòng và danh sách phòng vật lý từ SQL Server
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={refresh}
            disabled={busy}
            className="flex items-center gap-2 rounded-lg bg-white px-4 py-3 shadow-sm"
          >
            <RefreshCw size={18} />
            Tải lại
          </button>

          <button
            onClick={startCreate}
            disabled={busy}
            className="flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-3 font-semibold"
          >
            <Plus size={18} />
            Thêm loại phòng
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Loại phòng", types.length],
          ["Tổng phòng vật lý", totalRooms],
          ["Phòng có thể sử dụng", usableRooms]
        ].map(([label, number]) => (
          <div
            key={label}
            className="rounded-xl bg-white p-6 shadow-sm"
          >
            <p className="text-gray-500">{label}</p>
            <p className="mt-2 text-3xl font-bold">
              {number}
            </p>
          </div>
        ))}
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 p-4 text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-lg bg-green-50 p-4 text-green-700">
          {message}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-white p-6 shadow-sm"
        >
          <h2 className="mb-6 text-2xl font-bold">
            {editingId === null
              ? "Thêm loại phòng và số lượng"
              : "Chỉnh sửa loại phòng"}
          </h2>

          <div className="grid gap-5 md:grid-cols-2">
            <Field
              label="Tên loại phòng"
              value={form.name}
              onChange={v => setField("name", v)}
            />

            <Field
              label="Giá mỗi đêm (VNĐ)"
              type="number"
              min="0.01"
              step="0.01"
              value={form.price}
              onChange={v => setField("price", v)}
            />

            <Field
              label="Sức chứa tối đa"
              type="number"
              min="1"
              value={form.capacity}
              onChange={v => setField("capacity", v)}
            />

            <Field
              label="Diện tích (m²)"
              type="number"
              min="1"
              value={form.size}
              onChange={v => setField("size", v)}
            />

            {editingId === null && (
              <Field
                label="Số lượng phòng muốn tạo"
                type="number"
                min="1"
                max="200"
                value={form.quantity}
                onChange={v => setField("quantity", v)}
              />
            )}

            <Field
              label="URL hình ảnh (không bắt buộc)"
              required={false}
              value={form.image}
              onChange={v => setField("image", v)}
            />
          </div>

          {editingId !== null && (
            <p className="mt-4 rounded-lg bg-blue-50 p-3 text-blue-700">
              Muốn tăng hoặc giảm số lượng phòng, hãy
              chọn "Quản lý phòng" ở danh sách bên dưới.
            </p>
          )}

          <label className="mt-5 block">
            <span className="font-medium">Mô tả</span>
            <textarea
              rows="3"
              value={form.description}
              onChange={e =>
                setField("description", e.target.value)
              }
              className="mt-2 w-full rounded-lg border border-gray-300 p-3"
            />
          </label>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              disabled={busy}
              className="rounded-lg bg-amber-500 px-6 py-3 font-bold disabled:opacity-50"
            >
              {busy ? "Đang lưu..." : "Lưu"}
            </button>

            <button
              type="button"
              onClick={cancelForm}
              className="rounded-lg bg-gray-200 px-6 py-3"
            >
              Hủy
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
        {loading ? (
          <p className="p-6">Đang tải dữ liệu...</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-4">Loại phòng</th>
                <th className="p-4">Giá / đêm</th>
                <th className="p-4">Tổng</th>
                <th className="p-4">Sử dụng được</th>
                <th className="p-4">Bảo trì</th>
                <th className="p-4">Thao tác</th>
              </tr>
            </thead>

            <tbody>
              {types.map(type => (
                <tr key={type.id} className="border-t">
                  <td className="p-4 font-semibold">
                    {type.name}
                  </td>

                  <td className="p-4">
                    {money(type.price)}
                  </td>

                  <td className="p-4 font-bold">
                    {type.totalRooms}
                  </td>

                  <td className="p-4 text-green-700">
                    {type.usableRooms}
                  </td>

                  <td className="p-4 text-orange-600">
                    {type.maintenanceRooms}
                  </td>

                  <td className="p-4">
                    <div className="flex flex-wrap gap-3">
                      <button
                        onClick={() => openInventory(type)}
                        className="flex items-center gap-1 text-blue-700"
                      >
                        <Eye size={17} />
                        Quản lý phòng
                      </button>

                      <button
                        onClick={() => startEdit(type)}
                        title="Sửa loại phòng"
                      >
                        <Pencil size={18} />
                      </button>

                      <button
                        onClick={() => handleDeleteType(type)}
                        title="Xóa loại phòng"
                        className="text-red-600"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selectedType && (
        <div className="rounded-xl bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold">
                Phòng vật lý — {selectedType.name}
              </h2>
              <p className="mt-1 text-gray-500">
                Quản lý từng mã phòng
              </p>
            </div>

            <button
              onClick={() => setSelectedType(null)}
              className="rounded-lg bg-gray-200 px-4 py-2"
            >
              Đóng
            </button>
          </div>

          <form
            onSubmit={handleAddQuantity}
            className="my-6 flex flex-wrap items-end gap-3"
          >
            <label>
              <span className="block font-medium">
                Số phòng muốn bổ sung
              </span>

              <input
                required
                type="number"
                min="1"
                max="200"
                value={quantityToAdd}
                onChange={e =>
                  setQuantityToAdd(e.target.value)
                }
                className="mt-2 w-40 rounded-lg border p-3"
              />
            </label>

            <button
              disabled={busy}
              className="flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-3 font-bold disabled:opacity-50"
            >
              <Plus size={18} />
              Thêm phòng
            </button>
          </form>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {physicalRooms.map(room => (
              <div
                key={room.id}
                className="rounded-xl border border-gray-200 p-4"
              >
                <div className="flex items-center justify-between">
                  <BedDouble className="text-slate-600" />
                  <span
                    className={
                      room.status === "Available"
                        ? "text-sm font-semibold text-green-700"
                        : "text-sm font-semibold text-orange-600"
                    }
                  >
                    {room.status === "Available"
                      ? "Có thể sử dụng"
                      : "Bảo trì"}
                  </span>
                </div>

                <h3 className="mt-3 text-xl font-bold">
                  {room.roomNumber}
                </h3>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    disabled={busy}
                    onClick={() => handleStatus(room)}
                    className="flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-2 text-sm disabled:opacity-50"
                  >
                    {room.status === "Available"
                      ? <Wrench size={16} />
                      : <CheckCircle2 size={16} />}

                    {room.status === "Available"
                      ? "Bảo trì"
                      : "Kích hoạt"}
                  </button>

                  <button
                    disabled={busy}
                    onClick={() => handleDeletePhysical(room)}
                    className="flex items-center gap-1 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 disabled:opacity-50"
                  >
                    <Trash2 size={16} />
                    Xóa
                  </button>
                </div>
              </div>
            ))}
          </div>

          {physicalRooms.length === 0 && (
            <p className="py-8 text-center text-gray-500">
              Loại phòng này chưa có phòng vật lý.
            </p>
          )}
        </div>
      )}
    </main>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  min,
  max,
  step,
  required = true
}) {
  return (
    <label className="block">
      <span className="font-medium">{label}</span>

      <input
        type={type}
        min={min}
        max={max}
        step={step}
        required={required}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="mt-2 w-full rounded-lg border border-gray-300 p-3"
      />
    </label>
  );
}
