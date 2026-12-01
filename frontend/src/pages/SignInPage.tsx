import { zodResolver } from '@hookform/resolvers/zod'
import { CircleAlert } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useSessionState } from '../auth/SessionProvider'
import { SignInError } from '../auth/supabase'
import { buttonClass } from '../components/Button'
import { ConnectionBanner } from '../components/ConnectionBanner'
import { Field, Input } from '../components/forms/Field'
import { Logo } from '../components/Logo'
import { Panel } from '../components/Panel'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const signInSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, { error: 'Enter your email.' })
    .refine((value) => EMAIL.test(value), { error: 'Enter an email address like dana@example.com.' }),
  password: z.string().min(1, { error: 'Enter your password.' }),
})

type SignInValues = z.infer<typeof signInSchema>

/**
 * The band with only the logo, and one panel centered under it (spec 4.7): the sign-in
 * screen, and what shows while Accountable starts.
 */
export function SignInFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-page pb-7">
      <ConnectionBanner />
      <header className="bg-band px-6 text-ink-on-dark" data-testid="band">
        <div className="mx-auto max-w-[1440px]">
          <div className="flex h-16 items-center">
            <Logo />
          </div>
          <div className="flex items-baseline gap-3.5 pt-[22px]">
            <h1 className="m-0 text-[28px] font-semibold tracking-[-0.01em] text-white">Sign in</h1>
            <span className="font-serif text-[20px] text-ink-on-dark-dim italic">
              Use the email your team added you with
            </span>
          </div>
          <div className="h-24" />
        </div>
      </header>
      <main className="-mt-[72px] px-6">
        <Panel as="div" className="mx-auto w-[400px] max-w-full">
          {children}
        </Panel>
      </main>
    </div>
  )
}

/** Signing in with an email and password (spec 3.14). Signed out, every address shows this. */
export function SignInPage() {
  const session = useSessionState()
  const [failure, setFailure] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  })
  const notice = session.status === 'signed-out' ? session.notice : null

  const submit = handleSubmit(async ({ email, password }) => {
    if (session.status !== 'signed-out') return
    setFailure(null)
    try {
      await session.signIn(email, password)
    } catch (error) {
      setFailure(error instanceof SignInError ? error.message : 'Signing in failed. Try again.')
    }
  })
  const signingIn = formState.isSubmitting

  return (
    <SignInFrame>
      <form onSubmit={submit} noValidate aria-label="Sign in">
        {notice && <p className="m-0 mb-4 text-[14px] text-ink-muted">{notice}</p>}
        <Field label="Email" error={formState.errors.email?.message}>
          {(props) => <Input type="email" autoComplete="username" {...props} {...register('email')} />}
        </Field>
        <Field label="Password" error={formState.errors.password?.message}>
          {(props) => <Input type="password" autoComplete="current-password" {...props} {...register('password')} />}
        </Field>
        {failure && (
          <p role="alert" className="m-0 mb-3 flex items-center gap-1.5 text-[13px] font-medium text-alert-text">
            <CircleAlert size={15} aria-hidden="true" />
            {failure}
          </p>
        )}
        <button type="submit" className={`${buttonClass('primary')} w-full`} disabled={signingIn}>
          {signingIn ? 'Signing in' : 'Sign in'}
        </button>
        <p className="m-0 mt-4 text-[12px] text-ink-muted">
          No account, or forgot your password? Ask whoever looks after Accountable.
        </p>
      </form>
    </SignInFrame>
  )
}
