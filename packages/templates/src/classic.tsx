import { Document, Font, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { fileURLToPath } from "node:url";
import type { FinalResume } from "@resumith/core";

// Each URL is written out in full so that bundlers can find the files.
Font.register({
  family: "Source Serif 4",
  fonts: [
    { src: fileURLToPath(new URL("../fonts/SourceSerif4_400Regular.ttf", import.meta.url)), fontWeight: 400 },
    { src: fileURLToPath(new URL("../fonts/SourceSerif4_600SemiBold.ttf", import.meta.url)), fontWeight: 600 },
  ],
});
// Hyphenating words would corrupt the extracted text. Only words too long for a line may break.
Font.registerHyphenationCallback((word) => (word.length > 60 ? (word.match(/.{1,20}/gu) ?? [word]) : [word]));

const LABELS = {
  en: { summary: "Summary", experience: "Experience", projects: "Projects", skills: "Skills", education: "Education", certifications: "Certifications", languages: "Languages" },
  "pt-BR": { summary: "Resumo", experience: "Experiência", projects: "Projetos", skills: "Competências", education: "Formação", certifications: "Certificações", languages: "Idiomas" },
};

const s = StyleSheet.create({
  page: { fontFamily: "Source Serif 4", fontSize: 10, lineHeight: 1.35, paddingVertical: 42, paddingHorizontal: 50, color: "#1a1a1a" },
  name: { fontSize: 21, fontWeight: 600, lineHeight: 1.2 },
  headline: { fontSize: 11.5, marginTop: 2 },
  contact: { marginTop: 4, color: "#444444" },
  section: { marginTop: 12 },
  sectionTitle: { fontSize: 12, fontWeight: 600, borderBottomWidth: 0.75, borderBottomColor: "#888888", paddingBottom: 2, marginBottom: 5 },
  entry: { marginTop: 6 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  strong: { fontWeight: 600 },
  grow: { flex: 1 },
  muted: { color: "#444444" },
  bullet: { flexDirection: "row", marginTop: 2 },
  dot: { width: 11 },
});

const join = (parts: string[], sep = ", ") => parts.filter((p) => p.trim()).join(sep);
const dates = (start: string, end: string) => join([start, end], " – ");

function Bullet({ text }: { text: string }) {
  return (
    <View style={s.bullet}>
      <Text style={s.dot}>•</Text>
      <Text style={s.grow}>{text}</Text>
    </View>
  );
}

function Header({ title, aside, sub }: { title: string; aside?: string; sub?: string }) {
  return (
    <View>
      <View style={s.row}>
        <Text style={[s.strong, s.grow]}>{title}</Text>
        {aside ? <Text style={s.muted}>{aside}</Text> : null}
      </View>
      {sub ? <Text style={s.muted}>{sub}</Text> : null}
    </View>
  );
}

type Block = { head: ReactNode; rest: ReactNode[] };

/** The heading stays with its first bullet. */
const entry = (key: string, header: ReactNode, bullets: string[], first: boolean): Block => ({
  head: (
    <View key={key} style={first ? {} : s.entry} wrap={false}>
      {header}
      {bullets[0] ? <Bullet text={bullets[0]} /> : null}
    </View>
  ),
  rest: bullets.slice(1).map((b, i) => <Bullet key={`${key}.${i}`} text={b} />),
});

/** The section title stays with its first block, so it never ends a page alone. */
function Section({ title, blocks }: { title: string; blocks: Block[] }) {
  const [first, ...others] = blocks;
  if (!first) return null;
  return (
    <View style={s.section}>
      <View wrap={false}>
        <Text style={s.sectionTitle}>{title}</Text>
        {first.head}
      </View>
      {first.rest}
      {others.flatMap((b) => [b.head, ...b.rest])}
    </View>
  );
}

const line = (key: string, children: ReactNode): Block => ({ head: <Text key={key}>{children}</Text>, rest: [] });

export function Classic({ resume: r, size }: { resume: FinalResume; size: "A4" | "LETTER" }) {
  const t = LABELS[r.lang];
  const contact = [r.basics.email, r.basics.phone, r.basics.location, ...r.basics.links].filter(Boolean);
  return (
    <Document title={join([r.basics.name, r.basics.headline], " - ")} author={r.basics.name} language={r.lang}>
      <Page size={size} style={s.page}>
        <Text style={s.name}>{r.basics.name}</Text>
        {r.basics.headline ? <Text style={s.headline}>{r.basics.headline}</Text> : null}
        <Text style={s.contact}>
          {contact.flatMap((c, i) => [
            i ? "  |  " : "",
            /^https?:\/\//.test(c) ? <Link key={c} src={c} style={s.muted}>{c}</Link> : c,
          ])}
        </Text>
        {r.summary ? <Section title={t.summary} blocks={[line("summary", r.summary)]} /> : null}
        <Section
          title={t.experience}
          blocks={r.experience.map((e, i) =>
            entry(`e${i}`, <Header title={e.title} aside={dates(e.start, e.end)} sub={join([e.employer, e.location])} />, e.bullets, i === 0))}
        />
        <Section
          title={t.projects}
          blocks={r.projects.map((p, i) =>
            entry(`p${i}`, <Header title={p.name} aside={dates(p.start, p.end)} sub={p.link} />, p.bullets, i === 0))}
        />
        <Section
          title={t.skills}
          blocks={r.skills.map((g, i) =>
            line(`s${i}`, <>{g.name ? <Text style={s.strong}>{g.name}: </Text> : null}{g.skills.join(", ")}</>))}
        />
        <Section
          title={t.education}
          blocks={r.education.map((e, i) =>
            entry(`d${i}`, <Header title={join([e.degree, e.field])} aside={dates(e.start, e.end)} sub={e.institution} />, e.details, i === 0))}
        />
        <Section title={t.certifications} blocks={r.certifications.map((c, i) => line(`c${i}`, join([c.name, c.issuer, c.date])))} />
        <Section title={t.languages} blocks={r.languages.map((l, i) => line(`l${i}`, join([l.language, l.level])))} />
        {r.custom.map((c, i) => (
          <Section key={i} title={c.title} blocks={c.bullets.map((b, j) => ({ head: <Bullet key={j} text={b} />, rest: [] }))} />
        ))}
      </Page>
    </Document>
  );
}
