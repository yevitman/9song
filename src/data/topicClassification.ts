export const TOPIC_NAMES = [
  "하나님 찬양",
  "예수 그리스도",
  "성탄",
  "십자가·속죄",
  "부활",
  "성령",
  "기도",
  "전도·선교",
  "천국·영생",
  "위로·평안",
  "헌신·성화",
  "감사",
] as const;

export function classifyHymnTopics(chapter: number): string[] {
  const topics = new Set<string>();

  if (chapter >= 1 && chapter <= 62) topics.add("하나님 찬양");
  if ([67, 70, 75, 78, 79, 88, 100, 240, 241, 242, 245].includes(chapter)) topics.add("하나님 찬양");
  if (chapter >= 104 && chapter <= 129) topics.add("성탄");
  if (
    (chapter >= 130 && chapter <= 148) ||
    (chapter >= 182 && chapter <= 208) ||
    (chapter >= 270 && chapter <= 280)
  ) {
    topics.add("십자가·속죄");
  }
  if (chapter >= 149 && chapter <= 160) topics.add("부활");
  if (chapter >= 169 && chapter <= 181) topics.add("성령");
  if (
    (chapter >= 63 && chapter <= 103) ||
    (chapter >= 161 && chapter <= 168) ||
    [84, 85, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99].includes(chapter)
  ) {
    topics.add("예수 그리스도");
  }
  if (
    (chapter >= 210 && chapter <= 220) ||
    (chapter >= 250 && chapter <= 269) ||
    (chapter >= 502 && chapter <= 524)
  ) {
    topics.add("전도·선교");
  }
  if (
    (chapter >= 221 && chapter <= 249) ||
    (chapter >= 525 && chapter <= 558) ||
    (chapter >= 290 && chapter <= 299)
  ) {
    topics.add("천국·영생");
  }
  if (
    (chapter >= 400 && chapter <= 445) ||
    (chapter >= 456 && chapter <= 479) ||
    (chapter >= 337 && chapter <= 349)
  ) {
    topics.add("위로·평안");
  }
  if (
    (chapter >= 480 && chapter <= 495) ||
    (chapter >= 360 && chapter <= 368) ||
    (chapter >= 450 && chapter <= 455)
  ) {
    topics.add("기도");
  }
  if (
    (chapter >= 320 && chapter <= 399) ||
    (chapter >= 446 && chapter <= 455) ||
    (chapter >= 496 && chapter <= 501) ||
    [71, 72, 281, 282, 283, 284, 285].includes(chapter)
  ) {
    topics.add("헌신·성화");
  }
  if (
    [20, 21, 23, 24, 28, 40, 41, 42, 43, 44, 45, 46, 47, 48].includes(chapter) ||
    (chapter >= 300 && chapter <= 319) ||
    [405, 410, 420, 428, 455, 460, 492, 551, 552, 553].includes(chapter) ||
    (chapter >= 281 && chapter <= 289)
  ) {
    topics.add("감사");
  }

  if (topics.size === 0) {
    if (chapter < 100) topics.add("하나님 찬양");
    else if (chapter < 200) topics.add("예수 그리스도");
    else if (chapter < 300) topics.add("전도·선교");
    else if (chapter < 400) topics.add("헌신·성화");
    else if (chapter < 500) topics.add("위로·평안");
    else topics.add("천국·영생");
  }

  return Array.from(topics);
}
