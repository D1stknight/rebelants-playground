import { raapDiscordPlayerCookie, raapDiscordPlayerSettings } from "../../../../lib/server/raap-discord-player";
import { saveDiscordPic } from "../../../../lib/server/cards";
import type { NextApiRequest, NextApiResponse } from "next";
import { DISCORD_SESSION_COOKIE, sessionSetCookie, signDiscordSession } from "../../../../lib/player-session";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return res.status(500).send("Missing DISCORD_CLIENT_ID or DISCORD_CLIENT_SECRET");
  }

  const code = String(req.query.code || "");
  const state = String(req.query.state || "");
  const stateCookie = req.cookies["ra_discord_state"] || "";
  const clearState = [
    `ra_discord_state=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
    `ra_discord_redir=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
  ];

  // Always back to the page the sign-in started from, on the host the callback came in on
  const backTo = (query: string) => {
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "");
    const proto = req.headers["x-forwarded-proto"] || "https";
    const rawReturn = (() => { try { return decodeURIComponent(String(req.cookies?.ra_return_to || "/")); } catch { return "/"; } })();
    const returnPath = (() => { try { return new URL(rawReturn).pathname || "/"; } catch { return rawReturn.startsWith("/") ? rawReturn : "/"; } })();
    return res.redirect(`${proto}://${host}${returnPath}${query}`);
  };

  // Cancel on Discord's screen (?error=access_denied, no code): straight back to the page, not signed in,
  // instead of a "Missing code" page the player has to press Back through.
  if (!code || req.query.error) {
    res.setHeader("Set-Cookie", clearState);
    return backTo("");
  }
  if (!state || !stateCookie || state !== stateCookie) {
    return res.status(400).send("Invalid state");
  }

  // Use the exact redirect URI that was stored during login
  const storedRedir = req.cookies["ra_discord_redir"];
  const redirectUri = storedRedir
    ? decodeURIComponent(storedRedir)
    : process.env.DISCORD_REDIRECT_URI || "";

  if (!redirectUri) return res.status(500).send("Missing redirect URI");

  const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
    }),
  });

  const tokenJson: any = await tokenRes.json().catch(() => null);
  if (!tokenRes.ok || !tokenJson?.access_token) {
    return res.status(400).send("Token exchange failed: " + JSON.stringify(tokenJson));
  }

  const meRes = await fetch("https://discord.com/api/users/@me", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });

  const me: any = await meRes.json().catch(() => null);
  if (!meRes.ok || !me?.id) {
    return res.status(400).send("Failed to fetch Discord user");
  }

  const discordUserId = String(me.id);
  const discordName = String(me.global_name || me.username || "discord");

  // the round picture on the boards and in the player bar; a sign-in never waits on it or fails over it
  await Promise.race([saveDiscordPic(discordUserId, me.avatar).catch(() => 0), new Promise((r) => setTimeout(r, 1200))]);

  // Additional optional, authenticated game-learning identity. Preserve the
  // original login/profile and redirect even when RAAP is not configured.
  const learningCookies: string[] = [];
  const learning = raapDiscordPlayerSettings(process.env);
  if (learning) {
    try { learningCookies.push(raapDiscordPlayerCookie(discordUserId, learning)); }
    catch { /* A failed learning connection must not break Discord login. */ }
    finally { learning.key.fill(0); }
  }

  // The signed session is what the points routes believe (lib/server/player-auth.ts); ra_discord_user stays
  // for anything that still only shows the name.
  const signed = signDiscordSession(discordUserId, discordName);

  res.setHeader("Set-Cookie", [
    ...learningCookies,
    ...(signed ? [sessionSetCookie(DISCORD_SESSION_COOKIE, signed)] : []),
    `ra_discord_user=${encodeURIComponent(JSON.stringify({ discordUserId, discordName }))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`,
    ...clearState,
  ]);

  return backTo("?discord=1");
}
