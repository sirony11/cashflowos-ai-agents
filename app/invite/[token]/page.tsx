import { findUserByToken } from '@/lib/auth'
import SetPasswordForm from './SetPasswordForm'

// Invite / password-reset link. Excluded from the gate in proxy.ts.
export const dynamic = 'force-dynamic'

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const user = await findUserByToken(token)
  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="brand" style={{ marginBottom: 8 }}>
          <img className="logo-img" src="/logo.png" alt="" aria-hidden="true" /> SoarHighOS
        </div>
        {user ? (
          <>
            <h1 className="ph" style={{ fontSize: 18 }}>
              {user.status === 'invited' ? `Welcome, ${user.name}` : `Reset password for ${user.name}`}
            </h1>
            <p className="cap" style={{ margin: '4px 0 16px' }}>
              You&apos;ll sign in as <b>{user.email}</b>. Choose your password.
            </p>
            <SetPasswordForm token={token} />
          </>
        ) : (
          <>
            <h1 className="ph" style={{ fontSize: 18 }}>This link doesn&apos;t work</h1>
            <p className="cap" style={{ margin: '4px 0 0' }}>
              It has expired or was already used. Ask your admin for a new link.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
