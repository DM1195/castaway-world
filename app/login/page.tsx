const ERRORS: Record<string, string> = {
  wrong: "That passcode is wrong. Try again.",
  unset: "No passcode is set. Add OWNER_PASSCODE to .env.local (or to your host's environment variables), then restart the app. To look around first, run npm run demo.",
  short: "Your passcode is shorter than 12 characters. Set a longer OWNER_PASSCODE, then restart the app.",
  wait: "Too many tries. Wait 15 minutes, then try again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams;
  return (
    <main className="shell">
      <p className="label">Castaway World</p>
      <h1 className="page-h1">Enter passcode</h1>
      <form className="box" method="post" action="/api/login">
        <input type="hidden" name="next" value={next ?? "/"} />
        <label className="label" htmlFor="passcode">Passcode</label>
        <input className="input" id="passcode" name="passcode" type="password" required autoFocus />
        {error && ERRORS[error] && <p className="error">{ERRORS[error]}</p>}
        <button className="btn btn-primary" type="submit">Enter</button>
      </form>
    </main>
  );
}
