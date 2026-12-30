import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Session } from '@supabase/supabase-js'
import { expect, it, vi } from 'vitest'
import AuthGate from './AuthGate'

const fixture = vi.hoisted(() => ({
  listener: undefined as ((event: string, session: Session | null) => void) | undefined,
  lookup: vi.fn(),
}))

vi.mock('./lib/supabase', () => ({
  supabase: {
    auth: { onAuthStateChange: (listener: typeof fixture.listener) => {
      fixture.listener = listener
      return {data:{subscription:{unsubscribe:() => { fixture.listener = undefined }}}}
    }},
    from: () => ({select: () => ({eq: (_name: string, id: string) => ({maybeSingle: () => fixture.lookup(id)})})}),
  },
}))

vi.mock('./App', () => ({
  default: ({cloudIdentity}: {cloudIdentity:{accountId:string}}) => <input aria-label="Active draft field" defaultValue={cloudIdentity.accountId}/>,
}))

const session = (id: string) => ({user:{id}} as Session)
const membership = (id: string) => ({data:{family_id:'family-' + id,member_key:'you'},error:null})

it('keeps the signed-in workout UI mounted on refresh and ignores an old membership response after sign-out', async () => {
  let resolveSecond: (result: ReturnType<typeof membership>) => void = () => {}
  fixture.lookup.mockImplementation((id: string) => id === 'first' ? Promise.resolve(membership(id)) :
    new Promise(resolve => { resolveSecond = resolve }))
  render(<AuthGate/>)
  act(() => fixture.listener?.('INITIAL_SESSION',session('first')))
  const input = await screen.findByRole('textbox',{name:'Active draft field'})
  fireEvent.change(input,{target:{value:'unfinished sets'}})

  act(() => fixture.listener?.('TOKEN_REFRESHED',session('first')))
  act(() => fixture.listener?.('SIGNED_IN',session('first')))
  expect(screen.getByRole('textbox',{name:'Active draft field'})).toHaveValue('unfinished sets')
  expect(fixture.lookup).toHaveBeenCalledTimes(1)

  act(() => fixture.listener?.('SIGNED_IN',session('second')))
  await waitFor(() => expect(fixture.lookup).toHaveBeenCalledWith('second'))
  act(() => fixture.listener?.('SIGNED_OUT',null))
  await act(async () => resolveSecond(membership('second')))
  expect(screen.getByRole('heading',{name:'Welcome back.'})).toBeInTheDocument()
  expect(screen.queryByRole('textbox',{name:'Active draft field'})).not.toBeInTheDocument()
})
