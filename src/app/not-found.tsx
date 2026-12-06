import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-10">
      <h1 className="text-2xl font-bold">Not found</h1>
      <p className="mt-2">That page or issue does not exist. <Link href="/" className="underline">Go home</Link>.</p>
    </div>
  );
}
