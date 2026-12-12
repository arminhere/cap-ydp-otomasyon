import Link from "next/link";
import { getCurrentUser } from "@/lib/session";
import { logoutAction } from "@/actions/authActions";
import { db } from "@/lib/db";
import { NavLinks } from "./NavLinks";

export async function Navbar() {
  const user = await getCurrentUser();
  if (!user) return null;

  let displayName = user.email;
  let roleTitle = "Koordinatör";
  let unreadMessagesCount = 0;

  if (user.role === "STUDENT") {
    const student = await db.student.findUnique({
      where: { userId: user.id },
      select: { id: true, firstName: true, lastName: true },
    });
    if (student) {
      displayName = `${student.firstName} ${student.lastName}`;
      unreadMessagesCount = await db.message.count({
        where: {
          isRead: false,
          senderId: { not: user.id },
          thread: { studentId: student.id },
        },
      });
    }
    roleTitle = `${displayName} · Öğrenci`;
  } else if (user.role === "COORDINATOR") {
    unreadMessagesCount = await db.message.count({
      where: {
        isRead: false,
        sender: { role: "STUDENT" },
      },
    });
  } else if (user.role === "DEPARTMENT_HEAD") {
    roleTitle = "Bölüm Başkanı · Salt okunur";
  }

  return (
    <header className="bg-selcuk-blue border-b-2 border-selcuk-gold sticky top-0 z-50 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14">
          {/* Brand */}
          <Link
            href="/"
            className="font-bold text-white text-base tracking-tight hover:text-selcuk-gold transition flex items-center gap-2 shrink-0"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-selcuk-gold inline-block"></span>
            ÇAP / Yan Dal Paneli
          </Link>

          {/* Navigation (Desktop links & Mobile toggle) */}
          <NavLinks role={user.role} roleTitle={roleTitle} unreadCount={unreadMessagesCount} />

          {/* Desktop User Role Indicator & Logout */}
          <div className="hidden md:flex items-center gap-3 text-sm">
            <span className="text-slate-100 font-medium text-xs bg-white/10 px-2.5 py-1 rounded-md border border-white/20">
              {roleTitle}
            </span>

            <Link
              href="/sifre-degistir"
              className="text-xs text-slate-300 hover:text-selcuk-gold underline transition"
            >
              Şifre
            </Link>

            <form action={logoutAction} className="inline">
              <button
                type="submit"
                className="text-xs font-semibold text-selcuk-gold hover:text-amber-300 transition cursor-pointer"
              >
                Çıkış
              </button>
            </form>
          </div>
        </div>
      </div>
    </header>
  );
}
