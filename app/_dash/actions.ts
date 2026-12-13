'use server'
import { getCurrentUser } from '@/lib/auth'
import { addNote, removeNote, saveNote } from '@/lib/notes'

async function uid() { const u = await getCurrentUser(); if (!u) throw new Error('Please sign in again.'); return u.id }
export async function addNoteAction() { return addNote(await uid()) }
export async function saveNoteAction(id: number, patch: { text?: string; color?: string }) { return saveNote(await uid(), id, patch) }
export async function removeNoteAction(id: number) { return removeNote(await uid(), id) }
