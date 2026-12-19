import { redirect } from 'next/navigation'

// The Team overview was folded into Home (and the numbers there open the case lists).
export default function TeamPage() {
  redirect('/')
}
