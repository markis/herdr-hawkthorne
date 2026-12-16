// What characters say in some of their chats: lines from Community. A line is
// at most two rows of sixteen characters. Characters without any just chat.

export const LINES = {
  jeff: ["The Winger\nguarantee"],
  britta: ["Duh-doy!", "Bag-el"],
  abed: ["Cool. Cool\ncool cool.", "Six seasons\nand a movie!", "The darkest\ntimeline"],
  troy: ["Butt soup"],
  shirley: ["Ooh,\nthat's nice."],
  pierce: ["Streets ahead", "Razzle pzazzle"],
  dean: ["Gosh dean it", "Deanie,\nvidi, vici!"],
  chang: ["L'chaim!", "Hi, I'm Kevin."],
  leonard: ["No such thing\nas bad press"],
  garrett: ["Crisis alert!", "It's a\nbear dance!"],
};

/** A line and its reply; without `to`, anyone can give the reply. */
export const EXCHANGES = [
  { from: "troy", line: "I love you.", to: "abed", reply: "I know." },
  { from: "troy", line: "Troy and Abed", to: "abed", reply: "in the morning!" },
  { from: "leonard", line: "Leonard likes\nthis post!", reply: "Shut up,\nLeonard!" },
];

/** What two characters say, as [who, text] turns; null if neither has a line. */
export function script(a, b, seed) {
  const pairs = [[a, b], [b, a]];
  const options = [
    ...pairs.flatMap(([x, y]) => EXCHANGES.filter((e) => e.from === x && (e.to ?? y) === y && x !== y)
      .map((e) => [[x, e.line], [y, e.reply]])),
    ...[a, b].flatMap((who) => (LINES[who] ?? []).map((line) => [[who, line]])),
  ];
  return options.length ? options[seed % options.length] : null;
}
