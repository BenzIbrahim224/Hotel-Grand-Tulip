import React, { useMemo, useState } from 'react';
import {
  Grid3X3,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  OrchidRoomType,
  ROOM_IMAGES,
  ROOM_TYPES,
  RoomRecord,
  RoomStatus,
  UserRecord,
  UserRole,
} from '../../types/orchid';
import { formatUsd, roomStatusChar, roomStatusName } from '../../utils/orchidLogic';
import { ResilientImage } from '../ResilientImage';

interface OrchidRoomsViewProps {
  rooms: RoomRecord[];
  currentUser: UserRecord;
  onAddRoom: (room: Omit<RoomRecord, 'status' | 'guestUsername'>) => boolean;
  onEditRoom: (
    roomNumber: number,
    updates: Partial<Pick<RoomRecord, 'price' | 'type' | 'capacity'>>
  ) => void;
  onDeleteRoom: (roomNumber: number) => void;
  onToggleMaintenance: (roomNumber: number) => void;
  onStartBooking: (roomNumber: number, walkIn: boolean) => void;
}

const STATUS_TEXT: Record<RoomStatus, string> = {
  [RoomStatus.Available]: 'text-emerald-700 font-medium',
  [RoomStatus.Reserved]: 'text-sky-700 font-medium',
  [RoomStatus.Occupied]: 'text-amber-700 font-medium',
  [RoomStatus.Maintenance]: 'text-red-700 font-medium',
};

export function OrchidRoomsView({
  rooms,
  currentUser,
  onAddRoom,
  onEditRoom,
  onDeleteRoom,
  onToggleMaintenance,
  onStartBooking,
}: OrchidRoomsViewProps) {
  const isAdmin = currentUser.role === UserRole.Admin;
  const isManager = currentUser.role === UserRole.Manager;
  const isReception = currentUser.role === UserRole.Receptionist;
  const isStaff = currentUser.role !== UserRole.Guest;

  const [statusFilter, setStatusFilter] = useState<'All' | RoomStatus>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | OrchidRoomType>('All');
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'table' | 'board'>('grid');

  // Add room modal
  const [addOpen, setAddOpen] = useState(false);
  const [newNo, setNewNo] = useState('105');
  const [newType, setNewType] = useState<OrchidRoomType>('Double');
  const [newPrice, setNewPrice] = useState('95');
  const [newCap, setNewCap] = useState('2');
  const [addErr, setAddErr] = useState<string | null>(null);

  // Edit room modal
  const [editingRoom, setEditingRoom] = useState<RoomRecord | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editType, setEditType] = useState<OrchidRoomType>('Single');
  const [editCap, setEditCap] = useState('1');

  const sortedRooms = useMemo(
    () => [...rooms].sort((a, b) => a.number - b.number),
    [rooms]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortedRooms.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (typeFilter !== 'All' && r.type !== typeFilter) return false;
      if (q) {
        const hit =
          String(r.number).includes(q) ||
          r.type.toLowerCase().includes(q) ||
          (isStaff && r.guestUsername.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [sortedRooms, statusFilter, typeFilter, query, isStaff]);

  const counts = useMemo(
    () => ({
      all: rooms.length,
      a: rooms.filter((r) => r.status === RoomStatus.Available).length,
      r: rooms.filter((r) => r.status === RoomStatus.Reserved).length,
      o: rooms.filter((r) => r.status === RoomStatus.Occupied).length,
      m: rooms.filter((r) => r.status === RoomStatus.Maintenance).length,
    }),
    [rooms]
  );

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(newNo, 10);
    const price = parseFloat(newPrice);
    const cap = parseInt(newCap, 10);
    if (Number.isNaN(num) || num < 1 || num > 9999) {
      setAddErr('Room number must be between 1 and 9999.');
      return;
    }
    if (rooms.some((r) => r.number === num)) {
      setAddErr(`Room ${num} already exists.`);
      return;
    }
    if (Number.isNaN(price) || price < 1 || price > 100000) {
      setAddErr('Price must be between $1.00 and $100,000.00.');
      return;
    }
    if (Number.isNaN(cap) || cap < 1 || cap > 6) {
      setAddErr('Capacity must be between 1 and 6 persons.');
      return;
    }
    const ok = onAddRoom({ number: num, type: newType, price, capacity: cap });
    if (ok) {
      setAddErr(null);
      setAddOpen(false);
    }
  };

  const openEdit = (r: RoomRecord) => {
    setEditingRoom(r);
    setEditPrice(String(r.price));
    setEditType(r.type);
    setEditCap(String(r.capacity));
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom) return;
    const price = parseFloat(editPrice);
    const cap = parseInt(editCap, 10);
    if (Number.isNaN(price) || price < 1) return;
    if (isAdmin) {
      onEditRoom(editingRoom.number, {
        price,
        type: editType,
        capacity: Math.max(1, Math.min(6, cap || 1)),
      });
    } else {
      onEditRoom(editingRoom.number, { price });
    }
    setEditingRoom(null);
  };

  const floors = useMemo(
    () => [...new Set(sortedRooms.map((r) => Math.floor(r.number / 100)))].sort((a, b) => a - b),
    [sortedRooms]
  );

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                { value: 'All', label: `All (${counts.all})` },
                { value: RoomStatus.Available, label: `Available (${counts.a})` },
                { value: RoomStatus.Reserved, label: `Reserved (${counts.r})` },
                { value: RoomStatus.Occupied, label: `Occupied (${counts.o})` },
                { value: RoomStatus.Maintenance, label: `Maintenance (${counts.m})` },
              ] as const
            ).map((t) => (
              <button
                key={String(t.value)}
                type="button"
                onClick={() => setStatusFilter(t.value)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                  statusFilter === t.value
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by room type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'All' | OrchidRoomType)}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:border-teal-600 focus:outline-none"
          >
            <option value="All">All Types</option>
            {ROOM_TYPES.map((rt) => (
              <option key={rt} value={rt}>
                {rt}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-48">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isStaff ? 'Room # or guest...' : 'Room # or type...'}
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`p-1.5 rounded-md ${
                viewMode === 'grid' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Table view"
              className={`p-1.5 rounded-md ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('board')}
              aria-label="ASCII Status Board view"
              className={`p-1.5 rounded-md ${
                viewMode === 'board' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" />
            </button>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setAddErr(null);
                setAddOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Room
            </button>
          )}
        </div>
      </div>

      {/* Views */}
      {viewMode === 'board' ? (
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-6 font-mono text-xs text-slate-200 space-y-4">
          <div>
            <p className="text-teal-300 font-semibold">--- ROOM STATUS BOARD (roomBoard()) ---</p>
            <p className="text-slate-400 mt-0.5">
              (A = Available, R = Reserved, O = Occupied, M = Maintenance)
            </p>
          </div>
          <div className="space-y-2.5 overflow-x-auto">
            {floors.map((f) => {
              const list = sortedRooms.filter((r) => Math.floor(r.number / 100) === f);
              return (
                <div key={f} className="whitespace-nowrap">
                  <span className="text-slate-400">
                    Floor {String(f).padStart(2, ' ')}:{' '}
                  </span>
                  {list.map((r) => {
                    const cls =
                      r.status === RoomStatus.Available
                        ? 'text-emerald-300'
                        : r.status === RoomStatus.Reserved
                          ? 'text-sky-300'
                          : r.status === RoomStatus.Occupied
                            ? 'text-amber-300'
                            : 'text-rose-400';
                    return (
                      <span key={r.number} className={`${cls} mr-3`}>
                        [{r.number}:{roomStatusChar(r.status)}]
                      </span>
                    );
                  })}
                </div>
              );
            })}
          </div>
          <p className="text-slate-400 pt-2 border-t border-slate-800 tabular-nums">
            Total {counts.all} | A:{counts.a} R:{counts.r} O:{counts.o} M:{counts.m}
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900">No rooms found.</p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('All');
              setTypeFilter('All');
              setQuery('');
            }}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg"
          >
            Clear Filters
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((room) => {
            const hasGuest =
              room.status === RoomStatus.Reserved || room.status === RoomStatus.Occupied;
            return (
              <article
                key={room.number}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                  <ResilientImage
                    src={ROOM_IMAGES[room.type]}
                    alt={`Room ${room.number} ${room.type}`}
                    className="w-full h-full object-cover"
                    fallbackLabel={`Room ${room.number}`}
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-base font-semibold text-slate-900 font-mono tabular-nums">
                        Room {room.number}
                      </h3>
                      <span className={`text-xs ${STATUS_TEXT[room.status]}`}>
                        {roomStatusName(room.status)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {room.type} · Floor {Math.floor(room.number / 100)} · {room.capacity} bed{room.capacity > 1 ? 's' : ''}
                    </p>
                    {isStaff && (
                      <p className="text-xs text-slate-500 font-mono">
                        Guest: {hasGuest ? room.guestUsername : 'NONE'}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold font-mono text-slate-900 tabular-nums">
                      {formatUsd(room.price)}
                      <span className="text-xs font-normal text-slate-500">/nt</span>
                    </span>

                    <div className="flex items-center gap-1.5">
                      {room.status === RoomStatus.Available && (
                        <button
                          type="button"
                          onClick={() => onStartBooking(room.number, isReception)}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
                        >
                          {isReception ? 'Walk-In' : 'Book'}
                        </button>
                      )}
                      {(isAdmin || isManager) &&
                        (room.status === RoomStatus.Available ||
                          room.status === RoomStatus.Maintenance) && (
                          <button
                            type="button"
                            onClick={() => onToggleMaintenance(room.number)}
                            title="Toggle Maintenance"
                            className="p-1.5 text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50"
                          >
                            <Wrench className="h-3.5 w-3.5" />
                          </button>
                        )}
                      {(isAdmin || isManager) && (
                        <button
                          type="button"
                          onClick={() => openEdit(room)}
                          title={isAdmin ? 'Edit room' : 'Update price'}
                          className="p-1.5 text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={hasGuest}
                          onClick={() => onDeleteRoom(room.number)}
                          title={
                            hasGuest
                              ? 'Cannot delete reserved or occupied room'
                              : 'Delete room'
                          }
                          className="p-1.5 text-slate-500 border border-slate-200 rounded-md hover:text-red-700 hover:border-red-200 disabled:opacity-35"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500">
                  <th className="py-2.5 pl-6 pr-3 font-medium">Room</th>
                  <th className="py-2.5 px-3 font-medium">Type</th>
                  <th className="py-2.5 px-3 font-medium">Beds</th>
                  <th className="py-2.5 px-3 font-medium text-right">Price/Nt</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  {isStaff && <th className="py-2.5 px-3 font-medium">Guest</th>}
                  <th className="py-2.5 pl-3 pr-6 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((r) => {
                  const hasGuest =
                    r.status === RoomStatus.Reserved || r.status === RoomStatus.Occupied;
                  return (
                    <tr key={r.number} className="hover:bg-slate-50">
                      <td className="py-3 pl-6 pr-3 font-mono font-semibold text-slate-900 tabular-nums">
                        {r.number}
                      </td>
                      <td className="py-3 px-3 text-slate-800">{r.type}</td>
                      <td className="py-3 px-3 font-mono text-slate-600 tabular-nums">
                        {r.capacity}
                      </td>
                      <td className="py-3 px-3 font-mono font-medium text-slate-900 text-right tabular-nums">
                        {formatUsd(r.price)}
                      </td>
                      <td className={`py-3 px-3 ${STATUS_TEXT[r.status]}`}>
                        {roomStatusName(r.status)}
                      </td>
                      {isStaff && (
                        <td className="py-3 px-3 font-mono text-slate-600">
                          {hasGuest ? r.guestUsername : '-'}
                        </td>
                      )}
                      <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap space-x-3">
                        {r.status === RoomStatus.Available && (
                          <button
                            type="button"
                            onClick={() => onStartBooking(r.number, isReception)}
                            className="text-teal-700 font-medium hover:underline"
                          >
                            {isReception ? 'Walk-In' : 'Book'}
                          </button>
                        )}
                        {(isAdmin || isManager) && (
                          <button
                            type="button"
                            onClick={() => openEdit(r)}
                            className="text-slate-700 hover:underline"
                          >
                            {isAdmin ? 'Edit' : 'Price'}
                          </button>
                        )}
                        {(isAdmin || isManager) && !hasGuest && (
                          <button
                            type="button"
                            onClick={() => onToggleMaintenance(r.number)}
                            className="text-slate-600 hover:underline"
                          >
                            {r.status === RoomStatus.Maintenance ? 'Restore' : 'Maint.'}
                          </button>
                        )}
                        {isAdmin && !hasGuest && (
                          <button
                            type="button"
                            onClick={() => onDeleteRoom(r.number)}
                            className="text-red-700 hover:underline"
                          >
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Room Modal (Admin) */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={handleAddSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Add New Room</h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 mb-1">Room Number (1–9999)</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={9999}
                  value={newNo}
                  onChange={(e) => setNewNo(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Room Type</label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as OrchidRoomType)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {ROOM_TYPES.map((rt) => (
                    <option key={rt} value={rt}>
                      {rt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Price per night ($)</label>
                <input
                  type="number"
                  required
                  min={1}
                  step="0.01"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Capacity (1–6)</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={6}
                  value={newCap}
                  onChange={(e) => setNewCap(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            {addErr && <p className="text-red-700 font-medium">{addErr}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="px-4 py-2 text-slate-700 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-white bg-slate-900 rounded-lg hover:bg-slate-800 font-medium"
              >
                Save to rooms.csv
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Room Modal */}
      {editingRoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingRoom(null)}
        >
          <form
            onSubmit={handleEditSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                {isAdmin ? `Edit Room ${editingRoom.number}` : `Update Price — Room ${editingRoom.number}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingRoom(null)}
                className="p-1 text-slate-400 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-slate-600 mb-1">Price per night ($)</label>
                <input
                  type="number"
                  required
                  min={1}
                  step="0.01"
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              {isAdmin && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">Type</label>
                    <select
                      value={editType}
                      onChange={(e) => setEditType(e.target.value as OrchidRoomType)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {ROOM_TYPES.map((rt) => (
                        <option key={rt} value={rt}>
                          {rt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">Capacity (1–6)</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={6}
                      value={editCap}
                      onChange={(e) => setEditCap(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRoom(null)}
                className="px-4 py-2 text-slate-700 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-white bg-slate-900 rounded-lg hover:bg-slate-800 font-medium"
              >
                Update Room
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
