'use server'

import { revalidatePath } from 'next/cache'
import { getCurrentUser, logActivity } from '@/lib/auth'
import { setOcDate } from '@/lib/oc'
import { addChecklistItem, addTask, deleteTask, removeChecklistItem, editTask, getMe, moveStage, setChecklist, setDue } from '@/lib/team'

type Result = { ok: boolean; message: string }

async function me() {
  const u = await getCurrentUser()
  if (!u) throw new Error('Please sign in again.')
  return getMe(u)
}

async function after(r: Result, me: { id: number; name: string }, action: string): Promise<Result> {
  if (r.ok) {
    await logActivity(me, action, r.message)
    revalidatePath('/', 'layout')
  }
  return { ok: r.ok, message: r.message }
}

export async function addTaskAction(input: { assigneeId: number; type: string; client: string; dueDate?: string; notes?: string }) {
  const m = await me(); return after(await addTask(m, input), m, 'Added task')
}
export async function moveStageAction(taskId: number, stage: string) {
  const m = await me(); return after(await moveStage(m, taskId, stage), m, 'Moved task')
}
export async function setDueAction(taskId: number, due: string) {
  const m = await me(); return after(await setDue(m, taskId, due), m, 'Changed due date')
}
export async function deleteTaskAction(taskId: number) {
  const m = await me(); return after(await deleteTask(m, taskId), m, 'Deleted task')
}

export async function setChecklistAction(taskId: number, key: string, state: 'pending' | 'done' | 'na') {
  const m = await me(); return after(await setChecklist(m, taskId, key, state), m, 'Updated checklist')
}
export async function setOcAction(taskId: number, date: string | null, reason?: string) {
  const m = await me(); return after(await setOcDate(m, taskId, date, reason), m, date ? 'Set OC date' : 'Removed OC date')
}
export async function editTaskAction(taskId: number, input: { client?: string; notes?: string; dueDate?: string }) {
  const m = await me(); return after(await editTask(m, taskId, input), m, 'Edited task')
}
export async function addChecklistItemAction(taskId: number, label: string) {
  const m = await me(); return after(await addChecklistItem(m, taskId, label), m, "Added checklist item")
}
export async function removeChecklistItemAction(taskId: number, key: string) {
  const m = await me(); return after(await removeChecklistItem(m, taskId, key), m, "Removed checklist item")
}
