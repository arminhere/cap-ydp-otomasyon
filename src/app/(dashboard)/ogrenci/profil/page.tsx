import { requireUserWithRole } from "@/lib/session";
import { db } from "@/lib/db";
import { User, Phone, Mail, GraduationCap } from "lucide-react";
import { StudentProfileForm } from "@/components/ActionFeedbackForms";
import { formatEnrollmentStatus, formatAdmissionType } from "@/lib/labels";

export default async function StudentProfilePage() {
  const user = await requireUserWithRole(["STUDENT"]);
  const student = await db.student.findUnique({
    where: { userId: user.id },
    include: {
      user: { select: { email: true } },
      homeDepartment: true,
      enrollments: {
        include: { program: true, protocol: true },
      },
    },
  });

  if (!student) {
    return (
      <div className="py-8">
        <p className="text-slate-600">Öğrenci profil kaydı bulunamadı.</p>
      </div>
    );
  }

  const enrollment = student.enrollments[0];

  return (
    <div className="space-y-6 max-w-4xl mx-auto py-2">
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <User className="w-6 h-6 text-blue-600" /> Öğrenci Profil ve İletişim Bilgileri
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Kayıtlı akademik bilgileriniz aşağıdadır. İletişim telefonunuzu ve ikincil e-posta adresinizi güncelleyebilirsiniz.
        </p>
      </div>

      {/* Academic Summary (Read-Only) */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
          <GraduationCap className="w-5 h-5 text-selcuk-blue" /> Akademik Kimlik Özeti
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
            <span className="text-xs text-slate-500 block">Ad Soyad</span>
            <span className="font-semibold text-slate-900">
              {student.firstName} {student.lastName}
            </span>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
            <span className="text-xs text-slate-500 block">Kurumsal E-posta</span>
            <span className="font-mono text-xs font-semibold text-slate-800 flex items-center gap-1.5 mt-0.5">
              <Mail className="w-3.5 h-3.5 text-slate-400" />
              {student.user.email}
            </span>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
            <span className="text-xs text-slate-500 block">ÇAP / YDP Öğrenci No</span>
            <span className="font-mono font-bold text-blue-900">{student.programStudentNo}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
            <span className="text-xs text-slate-500 block">Ana Dal Öğrenci No</span>
            <span className="font-mono font-semibold text-slate-800">{student.mainStudentNo}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
            <span className="text-xs text-slate-500 block">Ana Dal Bölümü & Danışman</span>
            <span className="font-medium text-slate-800">
              {student.homeDepartment.name} · {student.advisorName}
            </span>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
            <span className="text-xs text-slate-500 block">Program & Durum</span>
            <span className="font-medium text-slate-800">
              {enrollment?.program.name || "—"} (
              {formatEnrollmentStatus(enrollment?.status, enrollment?.program.type)})
            </span>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
            <span className="text-xs text-slate-500 block">Kabul Yarıyılı / Türü</span>
            <span className="font-medium text-slate-800">
              {student.admissionSemester}. Yarıyıl ({formatAdmissionType(student.admissionType)})
            </span>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
            <span className="text-xs text-slate-500 block">Kabul Ana Dal GANO</span>
            <span className="font-bold text-slate-900">{student.admissionGano.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* Editable Contact Information */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
          <Phone className="w-5 h-5 text-emerald-600" /> İletişim Bilgilerini Güncelle
        </h2>
        <StudentProfileForm
          defaultPhone={student.phone}
          defaultSecondaryEmail={student.secondaryEmail}
        />
      </div>
    </div>
  );
}
