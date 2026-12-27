import { useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  BookOpen,
  CircleHelp,
  Compass,
  FileText,
  Mail,
  Play,
  Scale,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import { actionFields } from "../lib/fields";
import { api } from "../api";

const FIELDS = actionFields();

export type InfoView =
  | "about"
  | "how-to-play"
  | "faq"
  | "privacy"
  | "terms"
  | "contact"
  | "sources"
  | "not-found";

export type PublicNavTarget = InfoView | "home" | "daily" | "play" | "leaderboard";

const UPDATED = "27 December 2026";

function PageShell({
  icon: Icon,
  title,
  intro,
  children,
  onNavigate,
}: {
  icon: typeof Compass;
  title: string;
  intro: string;
  children: ReactNode;
  onNavigate: (view: PublicNavTarget) => void;
}) {
  return (
    <article className="mx-auto w-full max-w-3xl">
      <button
        type="button"
        onClick={() => onNavigate("home")}
        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-4 py-2 font-black ring-1 ring-[var(--border)] transition hover:ring-[var(--accent)]"
      >
        <ArrowLeft size={17} aria-hidden /> Back to Home
      </button>
      <header className="mt-5">
        <h1 className="flex items-center gap-2.5 text-3xl font-black tracking-tight sm:text-4xl">
          <Icon size={34} className="shrink-0 text-[var(--accent)]" aria-hidden />
          {title}
        </h1>
        <p className="mt-2 text-lg font-medium text-[var(--dim)]">{intro}</p>
        <p className="mt-2 text-sm font-bold text-[var(--dim)]">Last updated: {UPDATED}</p>
      </header>
      <div className="mt-6 space-y-7 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-6 ring-1 ring-[var(--border)] sm:px-7">
        {children}
      </div>
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-black">{title}</h2>
      <div className="mt-2 space-y-3 font-medium leading-relaxed text-[var(--dim)] [&_strong]:text-[var(--text)] [&_a]:font-bold [&_a]:text-[var(--teal)] [&_a]:underline [&_li]:ml-5 [&_li]:list-disc">
        {children}
      </div>
    </section>
  );
}

function About({ onNavigate }: { onNavigate: (view: PublicNavTarget) => void }) {
  return (
    <PageShell
      icon={Compass}
      title="About GeoQuest Daily"
      intro="A free daily geography game for curious players everywhere: one mystery country, six clues, and a new challenge every day at 00:00 UTC."
      onNavigate={onNavigate}
    >
      <Section title="What is GeoQuest Daily?">
        <p>
          GeoQuest Daily turns the world map into a daily game. Guess the mystery
          country from clues about its region, population, land area, language,
          currency and neighbours, then keep exploring with flag, capital, outline,
          currency and language quizzes, Higher or Lower comparisons, World Map Pin,
          Border Chain, Time Attack, the Daily Trio and Challenge a Friend duels.
        </p>
        <p>
          Correct answers collect <strong>passport stamps for 193 countries</strong>,
          unlock badges, build your daily streak and — for registered players — earn
          a place on the public leaderboard.
        </p>
      </Section>
      <Section title="Free for guests, fuller with an account">
        <p>
          Guests can play Mystery Country, Flag Quiz, Capital Quiz and Higher or
          Lower without signing up. A free account needs only a username and a
          password of at least 8 characters — no email address or phone number —
          and unlocks every mode, the full Passport &amp; Badges collection and the
          leaderboard. Guest progress moves into the account when you register.
        </p>
      </Section>
      <Section title="Built for a global audience">
        <p>
          The daily mystery country is the same for every player in the world and
          changes at <strong>00:00 UTC</strong>, so friends in different time zones
          can compare results fairly. Country facts come from open datasets credited
          on the{" "}
          <button
            type="button"
            className="font-bold text-[var(--teal)] underline"
            onClick={() => onNavigate("sources")}
          >
            Data Sources
          </button>{" "}
          page.
        </p>
      </Section>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onNavigate("daily")}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
        >
          <Play size={18} aria-hidden /> Play today&apos;s mystery country
        </button>
        <button
          type="button"
          onClick={() => onNavigate("how-to-play")}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-5 py-3 font-black ring-1 ring-[var(--border)]"
        >
          <BookOpen size={18} aria-hidden /> How to Play
        </button>
      </div>
    </PageShell>
  );
}

function HowToPlay({ onNavigate }: { onNavigate: (view: PublicNavTarget) => void }) {
  return (
    <PageShell
      icon={BookOpen}
      title="How to Play"
      intro="Start with today's mystery country, then explore eleven game modes, collect passport stamps and climb the leaderboard."
      onNavigate={onNavigate}
    >
      <Section title="Mystery Country (the Daily)">
        <ul>
          <li>One country is hidden each day, the same for everyone worldwide.</li>
          <li>You get up to six guesses. Each guess reveals another clue.</li>
          <li>
            Clues cover region, population, land area, official language, currency
            and land neighbours. Fewer clues used means more points, up to 100.
          </li>
          <li>A new country arrives every day at 00:00 UTC. Playing daily builds your streak.</li>
        </ul>
      </Section>
      <Section title="Game modes">
        <ul>
          <li><strong>Flag Quiz, Capital Quiz, Outline Quiz, Currency Quiz, Language Quiz:</strong> 10 questions each.</li>
          <li><strong>Higher or Lower:</strong> compare population or land area; one wrong call ends the streak.</li>
          <li><strong>World Map Pin:</strong> tap the map where the country is; closer pins score more.</li>
          <li><strong>Border Chain:</strong> hop between land neighbours without repeating a country.</li>
          <li><strong>Time Attack:</strong> answer as many mixed questions as you can in 60 seconds.</li>
          <li><strong>Daily Trio:</strong> three quick challenges that are the same for everyone today.</li>
          <li><strong>Challenge a Friend:</strong> play 5 questions, share the code, and a friend plays the identical set.</li>
        </ul>
      </Section>
      <Section title="Passport stamps and badges">
        <p>
          Answering a country correctly in any mode earns its passport stamp. There
          are <strong>193 stamps</strong> to collect, plus badges for streaks, quiz
          scores, duels, regions and milestones. Registered players can pin up to
          three favourite badges to Home and Records.
        </p>
      </Section>
      <Section title="Guests and accounts">
        <p>
          Guests can play Mystery Country, Flag Quiz, Capital Quiz and Higher or
          Lower. The other modes, the full Passport &amp; Badges and a leaderboard
          place need a free account (username + password, minimum 8 characters).
          Your guest progress moves into your account when you register, and you can
          merge guest progress when you log in on a browser that has some.
        </p>
      </Section>
      <Section title="Leaderboard scoring">
        <p>
          Registered players are ranked by <strong>GeoQuest Score</strong>: Daily
          points as scored; quizzes, Higher or Lower and Border Chain earn 10 points
          per correct answer or link (maximum 300 per game); duels 20 per correct;
          Daily Trio 30 per challenge; Time Attack 5 per correct; World Map Pin
          points divided by 10.
        </p>
      </Section>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onNavigate("play")}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
        >
          <Play size={18} aria-hidden /> Choose a game mode
        </button>
        <button
          type="button"
          onClick={() => onNavigate("leaderboard")}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-5 py-3 font-black ring-1 ring-[var(--border)]"
        >
          <Trophy size={18} aria-hidden /> View leaderboard
        </button>
      </div>
    </PageShell>
  );
}

const FAQS: Array<[string, ReactNode]> = [
  [
    "Is GeoQuest Daily free?",
    "Yes. Guests play four modes free, and a free account unlocks everything. Boxes labelled “Advertisement” are placeholders for possible future ads; no real ads are running yet.",
  ],
  [
    "When does the daily country change?",
    "Every day at 00:00 UTC, the same moment for players in every time zone. The countdown on Home shows how long is left.",
  ],
  [
    "What can guests play?",
    "Mystery Country, Flag Quiz, Capital Quiz and Higher or Lower, plus the country explorer and leaderboard viewing. Outline Quiz, World Map Pin, Border Chain, Currency Quiz, Language Quiz, Time Attack, Daily Trio, Challenge a Friend and the full Passport & Badges are for registered players.",
  ],
  [
    "What do I need to register?",
    "Only a unique username (3–20 letters, numbers or underscores) and a password of at least 8 characters. A display name is optional. No email address, phone number or verification is required.",
  ],
  [
    "What happens to my guest progress when I register?",
    "It moves into your new account — results, streak, stamps, badges and records are kept, not duplicated. If you log in on a browser with separate guest progress, you will be offered a merge.",
  ],
  [
    "I forgot my password. Can you reset it?",
    "Because registration collects no email address or phone number, there is no password-reset link. Keep your password somewhere safe. If you are still logged in, you can change it in account settings. Otherwise you may need to create a new account.",
  ],
  [
    "How is the leaderboard ranked?",
    "By GeoQuest Score from real games: Daily points as scored; quizzes, Higher or Lower and Border Chain 10 points per correct answer or link (max 300 per game); duels 20 per correct; Daily Trio 30 per challenge; Time Attack 5 per correct; World Map Pin points divided by 10. Only registered players are listed.",
  ],
  [
    "How do I report an inappropriate username or display name?",
    "Use the Report button beside the player on the leaderboard. Reports are private and reviewed by the site owner; reporting does not notify the other player.",
  ],
  [
    "Can I download or delete my data?",
    "Yes. Logged-in players can download or copy a JSON copy of their account data, change their display name and password, sign out everywhere, and permanently delete their account from account settings.",
  ],
  [
    "Where do the country facts come from?",
    "Open datasets: mledoze/countries for country facts, the World Bank for population, FlagCDN for flags and Natural Earth outlines via world.geo.json. See Data Sources for details. Population figures are labelled with their year.",
  ],
  [
    "A country fact looks wrong. What can I do?",
    "Send a data-correction message through Contact with the country and the fact in question. Facts are reviewed against the source datasets before any change.",
  ],
];

function Faq({ onNavigate }: { onNavigate: (view: PublicNavTarget) => void }) {
  return (
    <PageShell
      icon={CircleHelp}
      title="Frequently Asked Questions"
      intro="Quick answers about playing, accounts, the leaderboard, privacy and country data."
      onNavigate={onNavigate}
    >
      <div className="space-y-3">
        {FAQS.map(([question, answer]) => (
          <details
            key={question}
            className="rounded-2xl bg-[var(--surface-alt)] px-4 py-3 ring-1 ring-[var(--border)]"
          >
            <summary className="cursor-pointer font-black">{question}</summary>
            <p className="mt-2 font-medium leading-relaxed text-[var(--dim)]">{answer}</p>
          </details>
        ))}
      </div>
      <p className="font-medium text-[var(--dim)]">
        Still stuck?{" "}
        <button
          type="button"
          className="font-bold text-[var(--teal)] underline"
          onClick={() => onNavigate("contact")}
        >
          Contact us
        </button>
        .
      </p>
    </PageShell>
  );
}

function Privacy({ onNavigate }: { onNavigate: (view: PublicNavTarget) => void }) {
  return (
    <PageShell
      icon={ShieldCheck}
      title="Privacy Policy"
      intro="What GeoQuest Daily stores, what is public, how it is protected, and the choices you have. Written in plain language."
      onNavigate={onNavigate}
    >
      <Section title="The short version">
        <p>
          GeoQuest Daily is designed to collect as little as possible. Guests play
          without an account. Registration asks only for a username and password —
          no email, phone number or real name. Your username, display name and game
          statistics are public on the leaderboard; your password is never stored in
          readable form. There are no real advertisements or third-party trackers in
          the game today.
        </p>
      </Section>
      <Section title="Data stored for guests">
        <p>
          When you play as a guest, your browser is given a random guest identifier.
          Your game results, scores, daily streak, passport stamps, badge progress
          and duel records are stored under that identifier so your progress
          survives reloads. No name or contact detail is attached to guest progress
          unless you type a player name for a duel.
        </p>
      </Section>
      <Section title="Data stored for registered accounts">
        <ul>
          <li><strong>Username</strong> (unique) and <strong>display name</strong> — both public.</li>
          <li><strong>Password</strong> — stored only as a salted PBKDF2 hash. The readable password is never stored or shown.</li>
          <li><strong>Login sessions</strong> — a random session token is kept in your browser; only its SHA-256 hash is stored on the server. Sessions expire after 90 days and can be ended at any time.</li>
          <li><strong>Progress</strong> — results, scores, streaks, passport stamps, badge unlocks and pins, and duel records, linked to your account.</li>
          <li><strong>Account creation date</strong>, used for leaderboard tie-breaking.</li>
        </ul>
      </Section>
      <Section title="What is public">
        <p>
          The leaderboard shows every registered player&apos;s <strong>display name,
          username, GeoQuest Score, games played, passport stamps, badge count and
          current daily streak</strong>. Duel opponents see the player name and score
          for that duel. Share cards and captions contain only what you choose to
          share, and the Mystery Country share card never reveals the daily answer.
          Guests are never listed on the leaderboard.
        </p>
        <p>
          Because your username and display name are public, do not use your real
          full name, email address, phone number or other personal details as a
          name. Display names containing links or contact details are rejected.
        </p>
      </Section>
      <Section title="Browser storage and cookies">
        <p>
          GeoQuest Daily itself does not set advertising or analytics cookies. It
          uses your browser&apos;s <strong>local storage</strong> for things the game
          needs to work: your guest identifier, login session token, account display
          name, duel player name, and the state of today&apos;s Mystery Country and
          Daily Trio so an unfinished game survives a reload. Clearing your
          browser&apos;s site data removes these; guest progress in that browser may
          then become unreachable, while account progress remains on the server.
        </p>
        <p>
          The hosting platform that serves this page may process basic technical
          information (such as IP address and browser type) to deliver and secure
          the site, under its own policies.
        </p>
      </Section>
      <Section title="Anti-bot and security measures">
        <p>
          To protect accounts and the leaderboard, the game uses a hidden honeypot
          field, single-use form tokens with a minimum fill time, rate limits,
          progressive delays after failed logins, and a short maths human-check
          after repeated suspicious attempts. Login and registration attempts are
          recorded using hashed identifiers, not extra personal data. Impossible
          scores and rapid-fire result submissions are rejected by the server.
        </p>
      </Section>
      <Section title="Reports and contact messages">
        <p>
          If you report a username or display name, the report (target name, reason
          and any details you add) is stored privately for moderation; you are
          recorded only as a hash, and the reported player is not notified. Contact
          form messages are stored for the site owner to review, together with your
          username if you are logged in and a reply contact only if you choose to
          provide one. Never send your password in a report or contact message.
        </p>
      </Section>
      <Section title="Advertisements">
        <p>
          Boxes labelled <strong>“Advertisement”</strong> are empty placeholders. No
          advertising network code, ad cookies or behavioural tracking run in
          GeoQuest Daily today. If real ads are added in the future, this policy
          will be updated first to explain what the ad provider collects and what
          choices you have.
        </p>
      </Section>
      <Section title="How long data is kept">
        <p>
          Account and progress data is kept while your account exists. Guest
          progress is kept under its random identifier until it is claimed by an
          account or removed. Expired login sessions and anti-bot tokens are
          deleted automatically. Reports and contact messages are kept for
          moderation and support review.
        </p>
      </Section>
      <Section title="Your choices and rights">
        <ul>
          <li><strong>See and export your data:</strong> account settings can download or copy a JSON copy of your account and game data.</li>
          <li><strong>Correct your name:</strong> change your display name at any time in account settings.</li>
          <li><strong>Control sessions:</strong> log out, sign out everywhere, or change your password (which signs out other sessions).</li>
          <li><strong>Delete your account:</strong> account settings permanently delete your account, results, stamps, badges, pins, sessions and leaderboard entry after password confirmation. A duel opponent keeps an anonymised “Deleted player” record so their own game history stays honest.</li>
          <li><strong>Ask questions:</strong> use the Contact page for privacy requests, including guest-progress questions.</li>
        </ul>
        <p>
          Depending on where you live, you may also have legal rights to access,
          correct, delete or restrict use of your personal data. The controls above
          are provided to everyone, wherever they play.
        </p>
      </Section>
      <Section title="Children">
        <p>
          GeoQuest Daily is a general-audience geography game and is not directed at
          children under 13. Players below the age of digital consent in their
          country should play as guests or with a parent or guardian&apos;s
          permission, and should never use personal details as a username or display
          name.
        </p>
      </Section>
      <Section title="Changes to this policy">
        <p>
          If what the game stores or shares changes — for example if real
          advertisements are introduced — this page will be updated and the
          “Last updated” date will change before the new practice begins.
        </p>
      </Section>
    </PageShell>
  );
}

function Terms({ onNavigate }: { onNavigate: (view: PublicNavTarget) => void }) {
  return (
    <PageShell
      icon={Scale}
      title="Terms of Use"
      intro="The simple rules for playing GeoQuest Daily fairly and keeping the leaderboard welcoming."
      onNavigate={onNavigate}
    >
      <Section title="Playing GeoQuest Daily">
        <p>
          GeoQuest Daily is a free geography game. By playing — as a guest or with
          an account — you agree to these terms and the Privacy Policy. If you do
          not agree, please do not play. Players below the age of digital consent in
          their country need a parent or guardian&apos;s permission for an account.
        </p>
      </Section>
      <Section title="Accounts">
        <ul>
          <li>Registration needs a unique username and a password of at least 8 characters. Keep your password secret; you are responsible for activity under your account.</li>
          <li>Because no email or phone is collected, a forgotten password cannot be reset. Keep it somewhere safe.</li>
          <li>One person should not create accounts to manipulate the leaderboard, evade moderation or impersonate others.</li>
          <li>You can delete your account at any time in account settings.</li>
        </ul>
      </Section>
      <Section title="Username and display-name rules">
        <p>
          Usernames are 3–20 letters, numbers or underscores; display names are up
          to 24 characters. Both are public, so they must not:
        </p>
        <ul>
          <li>be offensive, hateful, harassing or sexually explicit;</li>
          <li>impersonate GeoQuest Daily staff, another player or a real person;</li>
          <li>use reserved names such as “admin”, “support” or “official”;</li>
          <li>contain links, email addresses, phone numbers or other personal information;</li>
          <li>advertise products, services or external sites.</li>
        </ul>
        <p>
          Names that break these rules may be changed or removed, and accounts may
          be suspended. Anyone can report a name from the leaderboard.
        </p>
      </Section>
      <Section title="Fair play">
        <ul>
          <li>No bots, scripts, automation or exploits to create accounts, submit scores or farm stamps and badges.</li>
          <li>No tampering with results, streaks, duels or the leaderboard.</li>
          <li>Do not share today&apos;s mystery-country answer in a way that spoils the game for others before the day ends; share cards are designed not to reveal it.</li>
          <li>Be respectful in duel names and any message you send through Contact or reports.</li>
        </ul>
        <p>
          Scores or progress obtained unfairly may be removed, and accounts that
          repeatedly break these rules may be closed.
        </p>
      </Section>
      <Section title="Country data and accuracy">
        <p>
          Country facts come from open datasets credited on the Data Sources page.
          Population figures are labelled by year, capitals and currencies can
          change, and boundaries or names may be disputed. The game is for
          entertainment and learning; facts are provided as-is without a guarantee
          of completeness or accuracy. Corrections are welcome through Contact.
        </p>
      </Section>
      <Section title="Advertisements">
        <p>
          Boxes labelled “Advertisement” are currently empty placeholders. If real
          ads appear in the future they will be clearly labelled, and the Privacy
          Policy will explain any data the ad provider uses.
        </p>
      </Section>
      <Section title="Availability and changes">
        <p>
          The game may change, pause or end at any time, and features may be added
          or removed. Reasonable efforts are made to keep accounts and progress
          safe, but uninterrupted availability and permanent storage of progress
          cannot be guaranteed. Export your data from account settings if you want
          your own copy.
        </p>
      </Section>
      <Section title="Liability">
        <p>
          GeoQuest Daily is provided free and “as is”. To the extent allowed by
          law, the site owner is not liable for losses arising from using the game,
          losing account access, or relying on country facts. Nothing in these
          terms limits rights that cannot be limited by law.
        </p>
      </Section>
      <Section title="Changes to these terms">
        <p>
          These terms may be updated as the game grows. The “Last updated” date
          will change, and continuing to play after an update means you accept the
          revised terms.
        </p>
      </Section>
    </PageShell>
  );
}

function Sources({ onNavigate }: { onNavigate: (view: PublicNavTarget) => void }) {
  return (
    <PageShell
      icon={FileText}
      title="Data Sources & Attribution"
      intro="GeoQuest Daily is built on open data. Here is exactly where the country facts, flags and outlines come from."
      onNavigate={onNavigate}
    >
      <Section title="Country facts">
        <p>
          Names, capitals, regions, land area, languages, currencies, borders and
          coordinates come from the open{" "}
          <strong>mledoze/countries</strong> dataset (
          <a
            href="https://raw.githubusercontent.com/mledoze/countries/master/countries.json"
            target="_blank"
            rel="noreferrer"
          >
            countries.json
          </a>
          ). The game includes 193 independent countries; Vatican City is excluded
          because it has no World Bank population figure.
        </p>
      </Section>
      <Section title="Population">
        <p>
          Population figures come from the <strong>World Bank</strong> indicator
          SP.POP.TOTL (
          <a
            href="https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?format=json&per_page=20000&date=2023:2024"
            target="_blank"
            rel="noreferrer"
          >
            World Bank API
          </a>
          ), using the latest available year per country. The year is shown wherever
          a population figure appears, because countries report in different years.
        </p>
      </Section>
      <Section title="Flags and outlines">
        <p>
          Flag images come from <strong>FlagCDN</strong> and are stored with the
          game so they load reliably. Country outlines come from{" "}
          <strong>Natural Earth</strong> data via the open{" "}
          <strong>world.geo.json</strong> dataset (
          <a
            href="https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json"
            target="_blank"
            rel="noreferrer"
          >
            countries.geo.json
          </a>
          ); 166 of the 193 countries have outlines, so small island nations and
          microstates without one are excluded from the Outline Quiz only.
        </p>
      </Section>
      <Section title="Honest limits">
        <p>
          Country data is a snapshot, not a live feed: capitals, currencies,
          languages and borders can change, and some facts are politically
          sensitive or disputed. If you spot an error, send a data-correction
          message through{" "}
          <button
            type="button"
            className="font-bold text-[var(--teal)] underline"
            onClick={() => onNavigate("contact")}
          >
            Contact
          </button>{" "}
          and it will be checked against the sources above.
        </p>
      </Section>
    </PageShell>
  );
}

function Contact({
  visitorId,
  token,
  onNavigate,
}: {
  visitorId: string;
  token: string;
  onNavigate: (view: PublicNavTarget) => void;
}) {
  const [category, setCategory] = useState<
    "general" | "bug" | "account" | "privacy" | "data-correction" | "other"
  >("general");
  const [message, setMessage] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [website, setWebsite] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (working) return;
    if (message.trim().length < 10) {
      setError("Please write at least 10 characters so we can understand the issue.");
      return;
    }
    setError("");
    setNotice("");
    setWorking(true);
    try {
      const result = await api.submitContactMessage({
        visitorId,
        token: token || undefined,
        category,
        message: message.trim(),
        replyTo: replyTo.trim() || undefined,
        website,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setNotice(result.message);
      setMessage("");
      setReplyTo("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "The message could not be sent — check your connection and try again.",
      );
    } finally {
      setWorking(false);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-2xl bg-[var(--surface-alt)] px-4 py-3 font-semibold text-[var(--text)] ring-2 ring-[var(--border)] outline-none focus:ring-[var(--accent)]";

  return (
    <PageShell
      icon={Mail}
      title="Contact"
      intro="Questions, bugs, privacy requests and country-data corrections — send a message to the site owner."
      onNavigate={onNavigate}
    >
      <Section title="Before you write">
        <p>
          Many answers are already in the{" "}
          <button
            type="button"
            className="font-bold text-[var(--teal)] underline"
            onClick={() => onNavigate("faq")}
          >
            FAQ
          </button>
          . To report an inappropriate username or display name, use the Report
          button beside the player on the leaderboard instead.{" "}
          <strong>Never send your password</strong> — nobody from GeoQuest Daily
          will ask for it.
        </p>
        <p>
          Messages are stored privately for the site owner to review. If you are
          logged in, your username is attached so the issue can be found; a reply
          contact is stored only if you choose to provide one.
        </p>
      </Section>
      <form noValidate onSubmit={(event) => void submit(event)} className="relative">
        <label htmlFor="gq-contact-category" className="block font-black">
          Topic
        </label>
        <select
          {...FIELDS.submitContactMessage.category}
          id="gq-contact-category"
          value={category}
          onChange={(event) => setCategory(event.target.value as typeof category)}
          className={inputClass}
        >
          <option value="general">General question</option>
          <option value="bug">Bug report</option>
          <option value="account">Account help</option>
          <option value="privacy">Privacy request</option>
          <option value="data-correction">Country data correction</option>
          <option value="other">Other</option>
        </select>

        <label htmlFor="gq-contact-message" className="mt-4 block font-black">
          Message
        </label>
        <textarea
          {...FIELDS.submitContactMessage.message}
          id="gq-contact-message"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          rows={6}
          placeholder="Describe the question or problem. For a data correction, name the country and the fact."
          className={inputClass}
        />

        <label htmlFor="gq-contact-reply" className="mt-4 block font-black">
          Reply contact <span className="font-semibold text-[var(--dim)]">(optional)</span>
        </label>
        <input
          {...FIELDS.submitContactMessage.replyTo}
          id="gq-contact-reply"
          type="text"
          value={replyTo}
          onChange={(event) => setReplyTo(event.target.value)}
          autoComplete="email"
          placeholder="Only if you want a reply — stored with your message"
          className={inputClass}
        />

        {/* Honeypot: hidden from people, tempting for bots. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
          <label htmlFor="gq-contact-website">Website</label>
          <input
            {...FIELDS.submitContactMessage.website}
            id="gq-contact-website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-2xl bg-[var(--red)]/10 px-4 py-3 font-semibold ring-1 ring-[var(--red)]"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mt-4 rounded-2xl bg-[var(--teal)]/12 px-4 py-3 font-semibold ring-1 ring-[var(--teal)]"
          >
            {notice}
          </p>
        )}

        <button
          type="submit"
          disabled={working}
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3.5 font-black text-[var(--on-accent)] transition hover:brightness-110 disabled:opacity-50"
        >
          <Mail size={18} aria-hidden /> {working ? "Sending…" : "Send message"}
        </button>
      </form>
    </PageShell>
  );
}

function NotFound({ onNavigate }: { onNavigate: (view: PublicNavTarget) => void }) {
  return (
    <div className="mx-auto w-full max-w-3xl rounded-[var(--radius)] bg-[var(--surface)] px-6 py-12 text-center ring-1 ring-[var(--border)]">
      <Compass size={48} className="mx-auto text-[var(--accent)]" aria-hidden />
      <h1 className="mt-4 text-3xl font-black">404 — this country is off the map</h1>
      <p className="mx-auto mt-2 max-w-md font-medium text-[var(--dim)]">
        The page you asked for does not exist in GeoQuest Daily. Head back home, or
        jump straight into today&apos;s mystery country.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => onNavigate("home")}
          className="rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
        >
          Back to Home
        </button>
        <button
          type="button"
          onClick={() => onNavigate("daily")}
          className="rounded-full bg-[var(--surface-alt)] px-6 py-3 font-black ring-1 ring-[var(--border)]"
        >
          Play today&apos;s Daily
        </button>
        <button
          type="button"
          onClick={() => onNavigate("faq")}
          className="rounded-full bg-[var(--surface-alt)] px-6 py-3 font-black ring-1 ring-[var(--border)]"
        >
          Read the FAQ
        </button>
      </div>
    </div>
  );
}

export function InfoPage({
  page,
  visitorId,
  token,
  onNavigate,
}: {
  page: InfoView;
  visitorId: string;
  token: string;
  onNavigate: (view: PublicNavTarget) => void;
}) {
  switch (page) {
    case "about":
      return <About onNavigate={onNavigate} />;
    case "how-to-play":
      return <HowToPlay onNavigate={onNavigate} />;
    case "faq":
      return <Faq onNavigate={onNavigate} />;
    case "privacy":
      return <Privacy onNavigate={onNavigate} />;
    case "terms":
      return <Terms onNavigate={onNavigate} />;
    case "sources":
      return <Sources onNavigate={onNavigate} />;
    case "contact":
      return <Contact visitorId={visitorId} token={token} onNavigate={onNavigate} />;
    case "not-found":
      return <NotFound onNavigate={onNavigate} />;
  }
}
