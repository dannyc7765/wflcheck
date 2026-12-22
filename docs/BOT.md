# Discord bot setup

Two slash commands, answered by the site itself at `/api/discord/interactions`. There is no bot process to run.

- `/wfl trade:<pasted trade>`: verdict, totals and share link
- `/value item:<name>`: one item's RAP

The code has to be live on https://wflcheck.com before step 3. Portal labels can change; these are the page names in Discord's docs.

## 1. Create the app
1. Open https://discord.com/developers/applications and log in.
2. Click **New Application**, name it `WFLCheck` and create it.
3. On **General Information**, copy the **Application ID** and the **Public Key**.

## 2. Give the site the public key
1. In Vercel, open the project, then **Settings → Environment Variables**.
2. Add `DISCORD_PUBLIC_KEY` with the public key, for **Production** only.
3. Go to **Deployments**, open the menu on the latest production deployment and click **Redeploy**. A new variable only applies to new deployments.
4. Check it: `curl -i -X POST https://wflcheck.com/api/discord/interactions` must answer **401**. A **503** means the key is missing, isn't 64 hex characters, or the redeploy hasn't finished.

## 3. Connect Discord to the site
1. Back on **General Information**, set **Interactions Endpoint URL** to `https://wflcheck.com/api/discord/interactions`.
2. Click **Save Changes**. Discord sends a test ping and a badly signed request, and saves only if both are answered correctly.

## 4. Register the commands
1. On the **Bot** page, click **Reset Token** and copy the token. It is a password: never commit it, post it or add it to Vercel.
2. In your local `.env`, set:
   ```
   DISCORD_APPLICATION_ID=<application id>
   DISCORD_BOT_TOKEN=<bot token>
   ```
3. Run:
   ```bash
   npm run bot:register -- --dry-run   # prints the two commands, sends nothing
   npm run bot:register                # prints "Registered: /wfl, /value"
   ```

Run it again only when `COMMANDS` in `src/lib/discord.ts` changes.

## 5. Install it
1. On the **Installation** page, tick both **User Install** and **Guild Install**.
2. Under **Install Link**, choose **Discord Provided Link**.
3. Under **Default Install Settings**, add the scope `applications.commands` to both. No `bot` scope and no permissions are needed.
4. Save, open the install link and add the app to your own private server.

With **User Install**, a trader can add the bot to their own account and use it in DMs. In other people's servers, the server's settings decide whether everyone sees the replies.

## 6. Try it
In your private server:
- `/wfl trade: grey evil for neighborly hang` shows a public verdict with a link
- `/wfl trade: zeus thunder for moon` privately asks which item you mean
- `/value item: moon` shows the RAP

Uses appear on `/admin/stats` as "Discord /wfl" and "Discord /value".

## If something breaks
| Symptom | Cause |
|---|---|
| Discord won't save the endpoint URL | The site answers 503 (step 2) or the public key belongs to another app |
| "The application did not respond" | The reply took over 3 seconds or failed. Look at the Vercel function logs |
| The commands don't show up | Restart Discord, then check step 4 printed "Registered" |

**Turn it off:** clear the Interactions Endpoint URL, or delete `DISCORD_PUBLIC_KEY` on Vercel and redeploy. The rest of the site isn't affected.
