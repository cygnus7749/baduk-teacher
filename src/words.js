// Every sentence the teacher can say. Nothing is made up while playing.
// Numbers are only for what the app counted on the board. The engine's points
// are an estimate that moves when it thinks longer, so they are never quoted,
// and what rests on them alone says '제 계산으로는'.
const COUNTS = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const stones = (n) => `돌 ${COUNTS[n] ?? n} 개`.replace(/(\d) 개/, '$1개');

const QUESTIONS = {
  danger: (f) => `검은 ${stones(f.count)}는 숨 쉴 자리가 하나만 남았습니다. 흰 돌이 그 자리에 오면 어떻게 될까요?`,
  missed: () => '흰 돌 가운데 바로 잡을 수 있는 돌이 있었습니다. 어디일까요?',
  cut: () => '검은 돌 두 무리가 아직 이어지지 않았습니다. 상대가 그 사이에 오면 어떻게 될까요?',
  bigger: () => '제 계산으로는 다른 곳에 더 큰 자리가 있었습니다. 어디일까요?',
  unknown: () => '제 계산으로는 이 수보다 나은 자리가 있었습니다. 다시 찾아보시겠습니까?',
};
const REASONS = {
  danger: (f, term) => `표시한 자리에 흰 돌이 오면 검은 ${stones(f.count)}가 잡힙니다${term}.`,
  missed: (f) => `표시한 자리에 두면 흰 ${stones(f.count)}를 잡습니다.`,
  cut: (f, term) => `표시한 자리에 흰 돌이 오면 검은 돌은 그 자리에서 이어질 수 없습니다${term}.`,
  bigger: () => '제 계산으로는 표시한 자리가 더 컸습니다.',
  unknown: () => '제 계산으로는 다른 곳이 더 컸습니다. 이유는 저도 쉬운 말로 설명하기 어렵습니다.',
};
const TERMS = { danger: '(단수)', cut: '(끊김)' };
const ILLEGAL = {
  occupied: '그곳에는 이미 돌이 있습니다.',
  suicide: '그곳은 숨 쉴 자리가 없어 둘 수 없습니다.',
  ko: '방금 잡힌 자리라 바로 되잡을 수 없습니다. 다른 곳에 한 번 둔 뒤에 둘 수 있습니다.',
};

export const question = (fact) => QUESTIONS[fact.kind](fact);
/** `timesSeen` counts this time too. The Go term appears from the third time. */
export const reason = (fact, timesSeen) => REASONS[fact.kind](fact, timesSeen >= 3 ? TERMS[fact.kind] ?? '' : '');
export const illegal = (why) => ILLEGAL[why];
export const NOT_SURE = '이 부분은 저도 확실하지 않습니다.';
export const HARDLY_ANY_LEFT = '이제 더 둘 곳이 거의 없습니다. 한 수 쉬면 집을 셉니다.';
export const NOT_SETTLED = '아직 정해지지 않은 곳이 있습니다. 표시한 곳을 살펴보십시오. 그래도 쉬려면 한 번 더 누르십시오.';
export const NOT_OVER = '아직 끝나지 않았습니다. 지금 쉬면 집을 잃을 수 있습니다. 그래도 쉬려면 한 번 더 누르십시오.';
export const SPOTS = '둘 만한 곳입니다. 제 계산으로는 이 가운데 하나가 가장 큽니다.';
export const ONE_SPOT = '제 계산으로는 지금 이 자리가 가장 큽니다.';
export const APP_PASSED = '상대가 한 수 쉬었습니다.';
export const ENGINE_STOPPED = '엔진이 멈췄습니다. 판은 저장되어 있습니다. 페이지를 다시 열어 주십시오.';

/** 28.5 -> '28집 반' */
export function area(n) {
  const whole = Math.floor(n);
  if (n === whole) return `${whole}집`;
  return whole ? `${whole}집 반` : '반 집';
}
export function result({ resigned, sure, margin }) {
  if (resigned) return '이 판은 여기서 마쳤습니다';
  if (!sure) return '이 판은 제가 정확히 세지 못했습니다';
  return `${area(Math.abs(margin))} ${margin > 0 ? '이겼습니다' : '졌습니다'}`;
}
export const GIFT = '저는 점이 찍힌 흰 돌 자리에 두었습니다. 제 계산으로는 점선 자리에 두었다면 제가 더 유리했습니다.';
export function giftSentence({ gifts, moreGifts, giftTotal }) {
  if (moreGifts) return `이 밖에도 크게 양보한 수가 ${COUNTS[moreGifts] ?? moreGifts} 번 더 있습니다.`;
  if (gifts.length) return '';
  return giftTotal < 1 ? '이번 판은 양보하지 않았습니다.' : '크게 양보한 수는 없고, 조금씩 양보했습니다.';
}
export const regret = (entry) => (entry.sure ? question(entry.fact) : NOT_SURE);
export const regretReason = (entry, timesSeen = 1) => (entry.sure ? reason(entry.fact, timesSeen) : '');
export const NO_REGRET = '크게 아쉬운 수가 없었습니다.';
export const filledOwn = (times) => (times < 2 ? '' : `이미 끝난 내 집 안에 ${COUNTS[times] ?? times} 번 두었습니다. 그런 곳은 두지 않아도 내 집입니다.`);
export const RETRY = { better: '원래 둔 수보다 나은 자리입니다.', same: '원래 둔 수와 비슷합니다.', worse: '원래 둔 수보다 아쉬운 자리입니다.' };
export const HOME_SCREEN = "브라우저 메뉴의 '홈 화면에 추가'를 쓰면 앱처럼 열 수 있습니다. 휴대폰에 따라 처음 한 번은 다시 받고, 두던 판은 따라가지 않습니다.";
export const CANNOT_COUNT = { doubtful: '누구의 집인지 확실하지 않은 곳이 있습니다. 더 두어 보면 알 수 있습니다.', differs: '엔진의 계산과 제가 센 결과가 다릅니다.' };

// --- problems: only what is counted on the board or proved by src/solve.js ---
const times = (n) => COUNTS[n] ?? n;
const places = (n) => (COUNTS[n] ? `${COUNTS[n]} 곳` : `${n}곳`);
const ORDER = ['첫', '두', '세', '네', '다섯'];
const problems = (n) => `${times(n)} 문제`;
export const puzzleWords = {
  where: (at, total) => `${problems(total)} 가운데 ${ORDER[at] ?? at + 1} 번째`,
  mix: (total, again) => [total - again && `새 문제 ${times(total - again)} 개`, again && `다시 만난 문제 ${times(again)} 개`].filter(Boolean).join(', '),
  all: (n) => `${problems(n)}를 모두 풀었습니다`,
  kind: ({ kind }) => `${{ catch: '흰 돌 잡기', save: '내 돌 살리기', live: '잡히지 않는 모양 만들기' }[kind]} 문제입니다. 천천히 보셔도 됩니다.`,
  LEVELS: { auto: '자동', easy: '쉬움', normal: '보통', hard: '어려움' },
  LEVEL_ABOUT: { auto: '맞힌 만큼 오르내립니다', easy: '두 수 만에 돌 잡기', normal: '세 수 만에 돌 잡기', hard: '여러 문제를 섞습니다' },
  CHOOSE_LEVEL: '고르면 아직 풀지 않은 오늘 문제부터 바뀝니다. 푼 기록은 그대로 남습니다.',
  HOW: '줄이 만나는 곳을 누르면 흐린 돌이 보이고, 한 번 더 누르면 놓입니다.',
  RIGHT: '한 번에 풀었습니다',
  AGAIN: '사흘 뒤부터 다시 나옵니다',
  end: (right) => `${right ? `${problems(right)}를 한 번에 풀었습니다. ` : ''}푹 주무십시오.`,
  task({ kind, moves }, count) {
    if (kind === 'catch') return `네모로 표시한 흰 ${stones(count)}를 잡아 보십시오. ${times(moves)} 수면 잡을 수 있습니다.`;
    if (kind === 'save') return `네모로 표시한 검은 ${stones(count)}가 곧 잡힙니다. 한 수로 살려 보십시오.`;
    return '네모로 표시한 검은 돌이 무엇을 해도 잡히지 않게, 한 수로 만들어 보십시오.';
  },
  good: (air) => `맞습니다. 흰 돌이 숨 쉴 자리는 ${places(air)}입니다. 이어서 두십시오.`,
  done({ kind }, taken) {
    if (kind === 'catch') return `잡았습니다. 흰 ${stones(taken)}를 따냈습니다.`;
    return kind === 'save' ? '맞습니다. 이제 세 수 안에는 잡히지 않습니다.' : '맞습니다. 이제 무엇을 해도 잡히지 않습니다.';
  },
  /** `air`, `taken` and `within` are for the board after White's reply; `left` is how many moves Black still had. */
  wrong({ puzzle: { kind, moves }, replied, air, taken, left, within }) {
    if (kind === 'catch') {
      if (!left) return `${times(moves)} 수 안에 잡지 못했습니다.`;
      return `${replied ? `흰 돌이 이렇게 받으면 숨 쉴 자리가 ${places(air)}입니다. ` : ''}이제 ${times(left)} 수로는 잡을 수 없습니다.`;
    }
    if (taken) return `흰 돌이 검은 ${stones(taken)}를 잡았습니다.`;
    if (kind === 'save') return `흰 돌이 이렇게 두면, 어떻게 두어도 ${within === 1 ? '다음 수에' : `${times(within)} 수 안에`} 잡힙니다.`;
    return '흰 돌이 먼저 두었습니다. 이제 한 수를 더 두어도 안전한 모양이 되지 않습니다.';
  },
  hint: '점선으로 표시한 세 곳 가운데 하나가 정답입니다.',
  answer: '점선으로 표시한 자리가 정답입니다. 직접 두어 보십시오.',
};
