import type { Terminal } from '@/features/claude/model/terminal'
import type { TalkSubject } from '@/features/talk/model/talk'

/** One string per subject, so the draft of a task and the draft of a project never meet. */
export function talkKey(subject: TalkSubject): string {
  return subject.kind === 'task' ? `task:${subject.taskId}` : `knowledge:${subject.projectId}`
}

/** Whether the talk's panel stands for `session`. A project has other sessions, and they are not its talk. */
export function isTalkSession(session: Terminal, subject: TalkSubject): boolean {
  if (subject.kind === 'task') return session.taskId === subject.taskId
  return session.projectId === subject.projectId && session.mode === 'DISCUSS_KNOWLEDGE' && session.kind === 'CHAT'
}
