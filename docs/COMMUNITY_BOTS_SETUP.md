# Community Bots Setup

Apply `supabase/migrations/065_community_bots.sql` and `supabase/migrations/125_community_bot_inbound_routes.sql` before enabling bot routing.

## Supabase secrets

Set these secrets for the `community-bot` Edge Function:

```sh
supabase secrets set \
  DISCORD_BOT_TOKEN="your-discord-bot-token" \
  TELEGRAM_BOT_TOKEN="your-telegram-bot-token"
```

The function also uses the platform-provided `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` values.

Deploy the sender and inbound webhook functions with:

```sh
supabase functions deploy community-bot
supabase functions deploy community-bot-inbound
```

`community-bot-inbound` is configured with JWT verification disabled because Telegram and the Discord bridge cannot send a Supabase user JWT. It validates `TELEGRAM_WEBHOOK_SECRET` or `DISCORD_BRIDGE_SECRET` before accepting events. Keep those secrets private and configure them as Edge Function secrets.

## Discord

1. Open the Discord Developer Portal and create or select the Xeevia application.
2. Create a Bot and copy its token into `DISCORD_BOT_TOKEN`.
3. Add the application client ID to the frontend environment as `REACT_APP_DISCORD_BOT_CLIENT_ID`.
4. Invite the bot with the dashboard link. Required permissions are View Channels, Send Messages, Embed Links, and Attach Files.
5. Reconnect Discord in Account > Identity so the `guilds` OAuth scope is granted.
6. In the Bots dashboard, choose **Discover servers**, select a shared server, then select its channel. No Discord IDs need to be copied manually.
7. Outbound posts work through the bot. Inbound Discord messages additionally require a separately hosted Discord Gateway bridge that forwards message events to `community-bot-inbound` with `x-discord-bridge-secret`. This repository currently contains the receiving function, not the bridge worker. Enable Discord's privileged Message Content intent for the bot.

The bot token must never be placed in frontend environment variables or database rows.

## Telegram

1. Open Telegram and message `@BotFather`.
2. Run `/newbot`, choose a name and username, and copy the token into `TELEGRAM_BOT_TOKEN`.
3. Add the bot to each target group or channel and grant permission to post.
4. Add each target chat ID in the Bots dashboard. Use the channel/group ID supplied by Telegram, commonly a negative number or `-100...` channel ID.

The first outbound flow is text plus the Xeevia link. Media attachments can be added to the Edge Function with platform-specific upload calls after the bot destination is verified.

## Inbound messages

Telegram channel posts and bot-visible group messages can be mirrored into a selected Xeevia channel. Configure `TELEGRAM_WEBHOOK_SECRET`, add the bot to the source chat/channel with the required visibility, then enable **Mirror inbound messages to Xeevia** on that destination. Telegram Stories and a personal account's status feed are not imported by the Bot API.

For Discord, the dashboard's inbound-route setting stores the destination mapping, but it does not itself receive Gateway events. A separate worker must maintain the Discord Gateway connection and forward message events; do not mark Discord inbound as operational until that worker is deployed and tested.
