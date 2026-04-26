// Curated NEON-MD config var presets.
// Each entry shows up as a one-tap chip in the deploy form.
export type EnvPreset = {
  key: string;
  defaultValue: string;
  description: string;
  secret?: boolean;
  /** "core" presets get pre-loaded into the editor on first render. */
  core?: boolean;
};

export const NEON_MD_PRESETS: EnvPreset[] = [
  {
    key: "PREFIX",
    defaultValue: ".",
    description: "Command prefix character",
    core: true,
  },
  {
    key: "OWNER_NUMBER",
    defaultValue: "",
    description: "Bot owner WhatsApp number with country code (e.g. 2348012345678)",
    core: true,
  },
  {
    key: "OWNER_NAME",
    defaultValue: "Neon User",
    description: "Display name of the bot owner",
    core: true,
  },
  {
    key: "BOT_NAME",
    defaultValue: "NEON-MD",
    description: "The bot's display name",
    core: true,
  },
  {
    key: "MODE",
    defaultValue: "public",
    description: "public = anyone can use • private = owner only",
    core: true,
  },
  {
    key: "AUTO_READ_STATUS",
    defaultValue: "true",
    description: "Auto-view contacts' status updates",
  },
  {
    key: "AUTO_REACT_STATUS",
    defaultValue: "true",
    description: "Auto-react to contacts' status updates",
  },
  {
    key: "ALWAYS_ONLINE",
    defaultValue: "true",
    description: "Keep WhatsApp showing as online",
  },
  {
    key: "ANTI_DELETE",
    defaultValue: "true",
    description: "Restore messages deleted by senders",
  },
  {
    key: "ANTI_CALL",
    defaultValue: "true",
    description: "Auto-reject incoming calls",
  },
  {
    key: "AUTO_TYPING",
    defaultValue: "false",
    description: "Show typing indicator before replies",
  },
  {
    key: "AUTO_RECORDING",
    defaultValue: "false",
    description: "Show 'recording audio' indicator before replies",
  },
  {
    key: "READ_MESSAGES",
    defaultValue: "false",
    description: "Auto-mark received messages as read",
  },
  {
    key: "WELCOME",
    defaultValue: "true",
    description: "Send welcome message to new group members",
  },
  {
    key: "GOODBYE",
    defaultValue: "true",
    description: "Send goodbye message when members leave",
  },
  {
    key: "ANTI_LINK",
    defaultValue: "false",
    description: "Auto-delete links posted in groups",
  },
  {
    key: "ANTI_BAD_WORD",
    defaultValue: "false",
    description: "Filter inappropriate words in groups",
  },
  {
    key: "STICKER_NAME",
    defaultValue: "NEON-MD",
    description: "Pack name shown on generated stickers",
  },
  {
    key: "TIMEZONE",
    defaultValue: "Africa/Lagos",
    description: "Timezone for scheduled tasks (IANA format)",
  },
];

export const RESERVED_KEYS = new Set(["SESSION_ID"]);
