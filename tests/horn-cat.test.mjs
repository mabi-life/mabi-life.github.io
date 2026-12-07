import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const src = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '../docs/horn/horn.js'),
  'utf8'
);
const rxM = src.match(/var RX=\{[\s\S]*?\};/);
const catM = src.match(/function cat\(m\)\{if\(!C\)return true;[\s\S]*?return r\}/);
assert.ok(rxM && catM, 'horn.js에서 RX/cat을 못 찾음');

function exclusive(m) {
  return new Function(
    'm',
    `${rxM[0]}
    var g=RX.g.test(m),w=RX.p.test(m)||RX.a.test(m),r=RX.r.test(m)||RX.q.test(m)||RX.d.test(m)||(w&&!RX.t.test(m)&&!g),b=!r&&(RX.k.test(m)||(RX.b.test(m)&&!w)),s=RX.s.test(m);
    return r?'파티':b?'구매':s?'판매':'기타';`
  )(m);
}

const cases = [
  ['파티', '#[채널22] 크롬 심연 구슬이상 분배 딜러 구해봅니다~ [2/4명]'],
  ['파티', '#[채널22] 크롬 심연 구슬이상 분배 딜러, 세바 구해봅니다~ [1/4명]'],
  ['파티', '탈라 같이 가주실분'],
  ['파티', '탈방엘 같이하실분 6채탈틴!'],
  ['파티', '모닝 글매 없나여'],
  ['파티', '크일 도시는분 계신가요~~'],
  ['파티', '#[채널7] 글매 1릴 올독식 딜러 모집 [3/8명]'],
  ['파티', '심연크롬바스 억분 딜러 구함'],
  ['구매', '예리한 칼날 개당 350 구해봐요'],
  ['구매', '브리 정수 코어 1300 삽니다'],
  ['구매', '에코 마리오네트 (남성용)의상 올리블구함'],
  ['구매', '투지 사줄사람 구함'],
  ['구매', '폴..리..포니...5.7억...삼미다...친쪽메...'],
  ['판매', '2차 프레스티지 오리지널 여성용 풀세트 9억 팝니두'],
  ['판매', '전해포 750 팝니동'],
  ['판매', '거불 인능상 500 팔아욤'],
  ['판매', '9억팔아봅니다'],
  ['판매', '거불 숙망 개당300에 팝니다'],
  ['기타', '세바 질문있습니다 악세 힐링 vs 파티힐링 뭐가 더 좋은가요'],
  ['기타', '정답 구구까까 나옴 땡컨'],
  ['기타', '자유길드 [혼자노기] 길원모집합니다 디코카톡x 솔플파티플 모두OK 편하게하실분 환영'],
  ['기타', '소규모 신생길드 [도란도담]에서 길드원을 모집합니다'],
  ['기타', '탈렴 세바 친구 구해요'],
  ['기타', '갈등의 파편 어떻게 구해요?'],
  ['기타', '이멘마하 결혼식장에서 합주하실분구함'],
  ['기타', '캐시로 골드를 팔아? 개에바임'],
  ['기타', '즐거운 스팀 배틀그라운드 하실분 ?'],
];

let passed = 0;
for (const [want, m] of cases) {
  const got = exclusive(m);
  assert.equal(got, want, `${want}이어야 하는데 ${got}: ${m}`);
  passed++;
}

// 구슬은 거래 키워드로 쓰지 않음 — 분배 규칙만 있는 파티 글
assert.equal(exclusive('#[채널7] 브리1-3 구슬순입 딜러구함 [2/4명]'), '파티');
passed++;

console.log('all', passed, 'ok');
