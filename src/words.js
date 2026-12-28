// Every sentence the teacher can say. Nothing is made up while playing.
const COUNTS = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const stones = (n) => `돌 ${COUNTS[n] ?? n} 개`.replace(/(\d) 개/, '$1개');
const points = (n) => `약 ${Math.round(n)}집`;

const QUESTIONS = {
  danger: (f) => `검은 ${stones(f.count)}는 숨 쉴 자리가 하나만 남았습니다. 흰 돌이 그 자리에 오면 어떻게 될까요?`,
  missed: () => '흰 돌 가운데 바로 잡을 수 있는 돌이 있었습니다. 어디일까요?',
  cut: () => '검은 돌 두 무리가 아직 이어지지 않았습니다. 상대가 그 사이에 오면 어떻게 될까요?',
  bigger: () => '다른 곳에 더 큰 자리가 있었습니다. 어디일까요?',
  unknown: () => '이 수보다 나은 자리가 있었습니다. 다시 찾아보시겠습니까?',
};
const REASONS = {
  danger: (f, term) => `표시한 자리에 흰 돌이 오면 검은 ${stones(f.count)}가 잡힙니다${term}.`,
  missed: (f) => `표시한 자리에 두면 흰 ${stones(f.count)}를 잡습니다.`,
  cut: (f, term) => `표시한 자리에 흰 돌이 오면 검은 돌은 그 자리에서 이어질 수 없습니다${term}.`,
  bigger: (f) => `표시한 자리가 ${points(f.loss)} 더 컸습니다.`,
  unknown: (f) => `다른 곳이 ${points(f.loss)} 더 컸습니다. 이유는 저도 쉬운 말로 설명하기 어렵습니다.`,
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
export const APP_PASSED = '상대가 한 수 쉬었습니다.';
export const ENGINE_STOPPED = '엔진이 멈췄습니다. 판은 저장되어 있습니다. 페이지를 다시 열어 주십시오.';
