import Link from "next/link";


export function LoadError({ error }: { error: unknown }) {
  return (
    <div className="card">
      <h2>Không lấy được số liệu</h2>
      <p className="mut">{error instanceof Error ? error.message : String(error)}</p>
      <p className="sm mut">
        Kiểm tra cấu hình ở trang <Link href="/ket-noi">Kết nối shop</Link>.
      </p>
    </div>
  );
}
