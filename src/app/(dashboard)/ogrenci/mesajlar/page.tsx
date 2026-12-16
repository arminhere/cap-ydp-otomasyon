import { requireUserWithRole } from "@/lib/session";
import { db } from "@/lib/db";
import { MessageSquare, Paperclip } from "lucide-react";
import { MessageComposerForm, RefreshOnUnreadCleared } from "@/components/InteractiveActionForms";

export default async function StudentMessagesPage() {
  const user = await requireUserWithRole(["STUDENT"]);
  const student = await db.student.findUnique({
    where: { userId: user.id },
    include: {
      enrollments: {
        include: { program: true },
      },
      messageThreads: {
        include: {
          messages: {
            include: { sender: true },
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });

  if (!student) {
    return <div>Öğrenci kaydı bulunamadı.</div>;
  }

  const thread = student.messageThreads[0];
  const isYandal = student.enrollments[0]?.program.type === "YANDAL";

  let clearedUnreadCount = 0;
  if (thread) {
    const cleared = await db.message.updateMany({
      where: {
        threadId: thread.id,
        senderId: { not: user.id },
        isRead: false,
      },
      data: { isRead: true },
    });
    clearedUnreadCount = cleared.count;
  }

  return (
    <div className="space-y-6">
      <RefreshOnUnreadCleared hasCleared={clearedUnreadCount > 0} />
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <MessageSquare className="w-6 h-6 text-purple-600" />{" "}
          {isYandal ? "Yan Dal Koordinatörü ile Yazışma" : "ÇAP Koordinatörü ile Yazışma"}
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Protokol dersleriniz, intibakınız, ders kayıtlarınız veya muafiyetlerinizle ilgili koordinatörünüze buradan mesaj gönderebilirsiniz.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 flex flex-col h-[550px]">
        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-100 text-sm">
          {!thread || thread.messages.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <MessageSquare className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              Henüz bir yazışma başlatmadınız. Aşağıdaki kutucuktan koordinatörünüze mesaj yazabilirsiniz.
            </div>
          ) : (
            thread.messages.map((m) => {
              const isMe = m.sender.id === user?.id;
              return (
                <div
                  key={m.id}
                  className={`p-3 rounded-xl max-w-[80%] shadow-sm ${
                    isMe
                      ? "ml-auto bg-blue-700 text-white"
                      : "mr-auto bg-white border border-slate-200 text-slate-800"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.body}</p>
                  {m.attachmentDocumentId && (
                    <a
                      href={`/api/documents/${m.attachmentDocumentId}/download`}
                      className={`mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold underline ${
                        isMe
                          ? "bg-blue-800 text-blue-100 hover:text-white"
                          : "bg-slate-100 text-blue-700 hover:text-blue-900"
                      }`}
                    >
                      <Paperclip className="w-3.5 h-3.5" /> Ekli Dosyayı İndir
                    </a>
                  )}
                  <span
                    className={`block text-[10px] mt-1.5 text-right ${
                      isMe ? "text-blue-200" : "text-slate-400"
                    }`}
                  >
                    {new Date(m.createdAt).toLocaleString("tr-TR", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              );
            })
          )}
        </div>

        {/* Input Bar */}
        <MessageComposerForm
          targetStudentId={student.id}
          subject="Öğrenci Danışmanlık Talebi"
          placeholder="Koordinatörünüze sormak istediğiniz konuyu yazınız..."
          variant="student"
        />
      </div>
    </div>
  );
}
