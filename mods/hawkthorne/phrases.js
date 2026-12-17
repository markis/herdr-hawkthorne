// What characters say in some of their chats: lines from Community. A line is
// at most two rows of sixteen characters. Characters without any just chat.

/** @type {Record<string, string[]>} */
export const LINES = {
  jeff: ["The Winger\nguarantee", "I regret\nnothing.", "You're the\nworst.", "You Britta'd it.", "Classic Wingers.", "Oh, Christmas\nTroy!", "No offense,\nTodd."],
  britta: ["Duh-doy!", "Bag-el", "I lived in\nNew York.", "I'm literally\ndying.", "Eat fresh!", "I'm a psych\nmajor!"],
  annie: ["Oh my gosh,\nyou guys!", "Everything!", "No more Winger\nspeeches!"],
  abed: ["Cool. Cool\ncool cool.", "Six seasons\nand a movie!", "The darkest\ntimeline", "I see your\nvalue now.", "Cruel. Cruel\ncruel cruel.", "Wait, there are\nother timelines?", "I'm a sexy cat!", "Inspector\nSpacetime!", "Not where,\nbut when!", "I'm Batman.", "Hot. Hot\nhot hot.", "Ab mentions."],
  troy: ["Set phasers\nto love me!", "You're the AT&T\nof people.", "I AM THE TRUEST\nREPAIRMAN!", "My emotions!", "Crazy-town\nbanana pants.", "Don't eat the\ncrab dip!", "That's wrinkling\nmy brain!", "My whole brain\nis crying!", "I'm giving you\nan all-tomato!", "Pretend you're\nasleep!", "Notches.", "I just wanted\na picture!"],
  shirley: ["Ooh,\nthat's nice.", "Don't call me\nhoney, honey.", "Baste your\nchubby cheeks!", "You're a bad\nperson!"],
  pierce: ["Streets ahead", "Razzle pzazzle", "I'll be a\nliving god!", "I'm a level five\nlaser lotus.", "You're streets\nbehind.", "I'm a real boy!", "Faaaabulous\nNeil!"],
  dean: ["Gosh dean it", "Deanie,\nvidi, vici!", "Oh, Britta's\nin this?", "What's Dean got\nto do with it?", "Jesus wept!", "Come on,\nI'm Dean!", "You're already\naccepted!", "Dean-a-ling!", "Welcome to\nGreendale!", "Dean-dong!", "I'm a peanut\nbar!", "Even his shadow!", "I'm a good dean.", "Jeffrey!"],
  chang: ["L'chaim!", "Hi, I'm Kevin.", "Safety first!", "I AM A SPANISH\nGENIUS!", "Fat dog for\nmidterms!", "I'll allow it.", "Fire can't go\nthrough doors!", "It's a palomino!", "I have\nChangnesia.", "El Tigre Chino!", "Haaam, girl!", "I am Senor\nChang!", "And I cannot\ndie!"],
  leonard: ["No such thing\nas bad press", "Get your hands\noff my Let's!", "It's a buy!", "Busted!"],
  garrett: ["Crisis alert!", "It's a\nbear dance!", "Bear down for\nmidterms!"],
};

/** A line and its reply; without `to`, anyone can give the reply.
 *  @type {{ from: string, line: string, to?: string, reply: string }[]} */
export const EXCHANGES = [
  { from: "troy", line: "I love you.", to: "abed", reply: "I know." },
  { from: "troy", line: "Troy and Abed", to: "abed", reply: "in the morning!" },
  { from: "troy", line: "Troy and Abed", to: "abed", reply: "are in mourning!" },
  { from: "troy", line: "Evil Troy and", to: "abed", reply: "Evil Abed!" },
  { from: "troy", line: "Donde esta la", to: "abed", reply: "biblioteca?" },
  { from: "jeff", line: "It's in your\nblood!", to: "troy", reply: "That's racist!" },
  { from: "leonard", line: "Leonard likes\nthis post!", reply: "Shut up,\nLeonard!" },
];

/** What two characters say, as [who, text] turns; null if neither has a line.
 *  @type {(a: string, b: string, seed: number) => [string, string][] | null} */
export function script(a, b, seed) {
  const pairs = [[a, b], [b, a]];
  /** @type {[string, string][][]} */
  const options = [
    ...pairs.flatMap(([x, y]) => EXCHANGES.filter((e) => e.from === x && (e.to ?? y) === y && x !== y)
      .map((e) => /** @type {[string, string][]} */ ([[x, e.line], [y, e.reply]]))),
    ...[a, b].flatMap((who) => (LINES[who] ?? []).map((line) => /** @type {[string, string][]} */ ([[who, line]]))),
  ];
  return options.length ? options[seed % options.length] : null;
}
