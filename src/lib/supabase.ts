import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

function accountClient() {
  if (!url || !key) return null
  try {
    return createClient(url, key, { auth: { detectSessionInUrl: false } })
  } catch { return null }
}

export const supabase = accountClient()

export async function readPages<T>(
  read: (from:number,to:number) => PromiseLike<{data:T[]|null;error:{message:string;code?:string}|null}>,
  active: () => boolean,
) {
  const size = 250
  const rows: T[] = []
  for (let offset=0;active();offset+=size) {
    const {data,error} = await read(offset,offset+size-1)
    if (error) return {data:null,error}
    rows.push(...data ?? [])
    if ((data?.length ?? 0)<size) break
  }
  return {data:rows,error:null}
}
