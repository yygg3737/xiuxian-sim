// 关系图 UI 概念稿：静态假数据，只用来看样子，不进游戏
import { createRoot } from 'react-dom/client';
import type { ReactNode } from 'react';
import type { Person } from '../src/core';
import { Avatar } from '../src/ui/Avatar';
import './concept.css';

type Kind = 'inner' | 'outer' | 'married' | 'dead';
interface Who {
  p: Person;
  kind: Kind;
  sub: string;
  auto?: boolean;
  leader?: boolean;
}

function mk(id: number, name: string, gender: 'M' | 'F', age: number, realm: number, kind: Kind, sub: string, extra: Partial<Who> = {}): Who {
  const p = {
    id, name, gender, ageMonths: age * 12, realm, stage: 1, alive: kind !== 'dead', aptitude: 60, comprehension: 60, traits: [], exp: 0,
    injury: 0, techniqueId: 'basic', task: 'cultivate', joinedMonth: 0, generation: 1,
  } as unknown as Person;
  return { p, kind, sub, ...extra };
}

const W = {
  yemo: mk(31, '叶墨', 'M', 317, 2, 'inner', '金丹·闭关', { leader: true }),
  wu: mk(2, '吴梦瑶', 'F', 200, 1, 'dead', '已故'),
  yecheng: mk(40, '叶承', 'M', 180, 1, 'inner', '筑基·修炼'),
  chen: mk(13, '陈锦', 'F', 175, 1, 'inner', '筑基·炼丹'),
  yelan: mk(25, '叶兰', 'F', 150, 1, 'married', '已嫁出'),
  zhang: mk(6, '张承', 'M', 160, 1, 'inner', '筑基·守山'),
  mengyao: mk(7, '叶梦瑶', 'F', 93, 1, 'inner', '筑基·修炼'),
  changfeng: mk(8, '叶长风', 'M', 13, 0, 'inner', '炼气·修炼', { auto: true }),
  bailie: mk(9, '白烈', 'M', 45, 0, 'outer', '外门·采药', { auto: true }),
  baicheng: mk(10, '白承', 'M', 33, 0, 'outer', '外门·历练', { auto: true }),
  xiao: mk(11, '萧景', 'M', 28, 0, 'outer', '外门·采药', { auto: true }),
  shenjing: mk(12, '沈景', 'M', 120, 1, 'outer', '外门·守山', { auto: true }),
  huang: mk(34, '黄雪', 'F', 110, 1, 'outer', '外门·炼丹', { auto: true }),
  shenyao: mk(14, '沈瑶', 'F', 20, 0, 'outer', '外门·修炼', { auto: true }),
  gu: mk(15, '顾墨', 'M', 40, 0, 'outer', '外门·采药', { auto: true }),
  wen: mk(16, '温烈', 'M', 35, 0, 'outer', '外门·守山', { auto: true }),
  liu: mk(17, '刘念', 'F', 30, 0, 'outer', '外门·修炼', { auto: true }),
};

const AV = 46;

function Face({ w, selected }: { w: Who; selected?: boolean }) {
  return (
    <div className={`face ${w.p.gender === 'M' ? 'm' : 'f'} ${w.kind} ${selected ? 'sel' : ''}`}>
      <Avatar p={w.p} size={AV} />
      <span className="age">{Math.floor(w.p.ageMonths / 12)}</span>
      {w.leader && <span className="tag leader">掌</span>}
      {w.kind === 'married' && <span className="tag married">嫁</span>}
      {w.auto && <span className="auto">托</span>}
    </div>
  );
}

function Plate({ w }: { w: Who }) {
  return (
    <div className={`cell ${w.kind}`}>
      <b>{w.p.name}</b>
      <small>{w.kind === 'married' ? '不可操控' : w.sub}</small>
    </div>
  );
}

/** 单人节点：x 为中心，y 为头像顶 */
function Single({ w, x, y, selected }: { w: Who; x: number; y: number; selected?: boolean }) {
  return (
    <div className="node" style={{ left: x - 36, top: y, width: 72 }}>
      <Face w={w} selected={selected} />
      <div className={`plate ${w.kind}`}>
        <Plate w={w} />
      </div>
    </div>
  );
}

/** 夫妻节点：两个头像挨着，共用一块名牌 */
function Couple({ a, b, x, y }: { a: Who; b: Who; x: number; y: number }) {
  return (
    <div className="node" style={{ left: x - 62, top: y, width: 124 }}>
      <div className="pair">
        <Face w={a} />
        <span className="knot" />
        <Face w={b} />
      </div>
      <div className="plate two">
        <Plate w={a} />
        <Plate w={b} />
      </div>
    </div>
  );
}

const PLATE_BOTTOM = AV + 36;
function blood(x1: number, y1: number, x2: number, y2: number) {
  const my = (y1 + y2) / 2;
  return <path className="l-blood" d={`M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}`} />;
}
function master(x1: number, y1: number, x2: number, y2: number) {
  const my = (y1 + y2) / 2;
  return <path className="l-master" d={`M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}`} />;
}

const RA = 10, RB = 132, RC = 254;

function Tree({ selected }: { selected?: string }) {
  return (
    <div className="tree">
      <svg className="lines" width="390" height="360">
        {/* 血脉 */}
        {blood(204, RA + PLATE_BOTTOM, 98, RB)}
        {blood(204, RA + PLATE_BOTTOM, 212, RB)}
        {blood(98, RB + PLATE_BOTTOM, 44, RC)}
        {blood(98, RB + PLATE_BOTTOM, 118, RC)}
        {/* 师徒：从师父脚下牵到徒弟头顶 */}
        {master(182, RA + PLATE_BOTTOM - 4, 322, RB)}
        {master(70, RB + PLATE_BOTTOM - 4, 196, RC)}
        {master(322, RB + PLATE_BOTTOM, 278, RC)}
        {master(322, RB + PLATE_BOTTOM, 350, RC)}
      </svg>
      <span className="gen" style={{ top: RA + 10 }}>一代</span>
      <span className="gen" style={{ top: RB + 10 }}>二代</span>
      <span className="gen" style={{ top: RC + 10 }}>三代</span>
      <Couple a={W.yemo} b={W.wu} x={204} y={RA} />
      <Couple a={W.yecheng} b={W.chen} x={98} y={RB} />
      <Single w={W.yelan} x={212} y={RB} />
      <Single w={W.zhang} x={322} y={RB} selected={selected === 'zhang'} />
      <Single w={W.mengyao} x={44} y={RC} />
      <Single w={W.changfeng} x={118} y={RC} />
      <Single w={W.bailie} x={196} y={RC} />
      <Single w={W.baicheng} x={278} y={RC} />
      <Single w={W.xiao} x={350} y={RC} />
    </div>
  );
}

function Shelves() {
  return (
    <div className="shelves">
      <div className="shelf">
        <h4>旁支 <small>与掌门一脉无关</small></h4>
        <div className="mini-tree">
          <svg className="lines" width="150" height="180">{blood(70, 6 + PLATE_BOTTOM, 70, 100)}</svg>
          <Couple a={W.shenjing} b={W.huang} x={70} y={6} />
          <Single w={W.shenyao} x={70} y={100} />
        </div>
      </div>
      <div className="shelf grow">
        <h4>无牵连 <small>没有道侣、师徒、血亲</small></h4>
        <div className="loose">
          {[W.gu, W.wen, W.liu].map((w) => (
            <div key={w.p.id} className="loose-one">
              <Face w={w} />
              <Plate w={w} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TopBar() {
  return (
    <div className="top">
      <div className="row1">
        <b>青云宗</b>
        <span>第 301 年 3 月 12 日</span>
      </div>
      <div className="res">
        <span>灵石 <b>536</b> <i>+184/年</i></span>
        <span>灵药 <b>36</b></span>
        <span>声望 <b>204</b></span>
        <span>气运 <b>143</b></span>
      </div>
      <div className="row3">
        <div className="speeds">
          <span>暂停</span><span>0.5×</span><span className="on">1×</span><span>2×</span><span>3×</span>
        </div>
        <span className="autobtn">托管<small>外门</small></span>
      </div>
    </div>
  );
}

function Legend() {
  return (
    <div className="legend">
      <span><i className="lg blood" />血脉</span>
      <span><i className="lg master" />师徒</span>
      <span><i className="dot outer" />外门</span>
      <span><i className="dot married" />已嫁出</span>
      <span><i className="dot auto">托</i>托管中</span>
    </div>
  );
}

function Tabs() {
  return (
    <div className="tabs">
      <span className="on">关系图</span><span>宗门</span><span>商城</span><span>纪事</span>
    </div>
  );
}

function Phone({ children, overlay, sel }: { children?: ReactNode; overlay?: ReactNode; sel?: boolean }) {
  return (
    <div className="phone">
      <TopBar />
      <Legend />
      <div className="body">
        <Tree selected={overlay && sel ? 'zhang' : undefined} />
        <Shelves />
      </div>
      <Tabs />
      {overlay && <div className="dim" />}
      {overlay}
      {children}
    </div>
  );
}

function Switch({ on }: { on?: boolean }) {
  return <span className={`switch ${on ? 'on' : ''}`}><i /></span>;
}

function PersonSheet() {
  const w = W.zhang;
  return (
    <div className="sheet">
      <div className="grab" />
      <div className="sh-head">
        <Face w={w} />
        <div className="sh-title">
          <b>张承</b>
          <span className="pill">内门 · 亲传</span>
          <span className="pill jade">筑基中期</span>
          <div className="meta">男 · 160 / 220 岁 · 资质 67 · 悟性 74</div>
        </div>
        <span className="x">×</span>
      </div>
      <div className="bar"><i style={{ width: '45%' }} /><span>修为 45%</span></div>
      <div className="label">差事</div>
      <div className="tasks">
        <span>修炼</span><span>采药</span><span>炼丹</span><span className="on">守山</span><span>外出历练</span>
      </div>
      <div className="label">功法</div>
      <div className="select">疾风诀（修得快）<i>▾</i></div>
      <div className="toggle">
        <div>
          <b>单独托管</b>
          <small>开启后由托管替他安排差事和功法</small>
        </div>
        <Switch />
      </div>
      <div className="rel">
        <span>师父 <a>叶墨</a></span>
        <span>徒弟 <a>白承</a> · <a>萧景</a></span>
        <span>道侣 无</span>
      </div>
      <div className="acts">
        <span>指婚</span><span>收徒</span><span>更多详情</span>
      </div>
    </div>
  );
}

function AutoSheet() {
  return (
    <div className="sheet">
      <div className="grab" />
      <div className="sh-head plain">
        <b className="big">托管设置</b>
        <span className="x">×</span>
      </div>
      <div className="group">
        <div className="toggle">
          <div>
            <b>外门弟子 · 一键托管</b>
            <small>9 人 · 差事和功法自动安排，灵石不够时优先采药</small>
          </div>
          <Switch on />
        </div>
        <div className="toggle">
          <div>
            <b>内门弟子 · 托管</b>
            <small>关闭 = 手动：在关系图上点人操作</small>
          </div>
          <Switch />
        </div>
        <div className="chips">
          <small>内门里单独托管的：</small>
          <span className="chip">叶长风 ×</span>
        </div>
      </div>
      <div className="label">大事也交给托管？</div>
      <div className="group">
        <div className="toggle"><b>宗门事件自动抉择</b><Switch /></div>
        <div className="toggle"><b>掌门继任自动选人</b><Switch /></div>
        <div className="toggle"><b>兽潮来时自动派人守山</b><Switch on /></div>
        <div className="toggle"><b>气运商城自动兑换</b><Switch /></div>
      </div>
      <p className="note">已嫁出、已离宗的人不算宗门弟子，不能操作，也不参与托管。</p>
    </div>
  );
}

function App() {
  return (
    <div className="board">
      <h1>关系图 UI 概念稿 <small>假数据 · 只看样子</small></h1>
      <div className="phones">
        <figure>
          <figcaption>① 关系图就是主界面</figcaption>
          <Phone />
          <ul className="notes">
            <li>道侣两个头像挨在一起，共用一块名牌，同排</li>
            <li>褐线 = 血脉，从夫妻中间牵到子女</li>
            <li>绿虚线 = 师徒，从师父牵到徒弟，徒弟在师父下面一排，一个师父可以牵很多徒弟</li>
            <li>与掌门一脉无关的放「旁支」，谁都不沾的放「无牵连」</li>
            <li>头像圈：蓝 = 男，红 = 女；外门是虚圈加灰名牌；嫁出去的变紫、标「嫁」、不可操控</li>
          </ul>
        </figure>
        <figure>
          <figcaption>② 点人物：直接在关系图上操作</figcaption>
          <Phone overlay={<PersonSheet />} sel />
          <ul className="notes">
            <li>点头像后从下面弹出操作面板，关系图在后面还能看到</li>
            <li>直接派差事：修炼 / 采药 / 炼丹 / 守山 / 外出历练</li>
            <li>每个人都可以单独托管，托管中的头像右下角有绿色「托」</li>
            <li>点父母、师父的名字直接跳到那个人</li>
          </ul>
        </figure>
        <figure>
          <figcaption>③ 托管设置（点顶栏「托管」）</figcaption>
          <Phone overlay={<AutoSheet />} />
          <ul className="notes">
            <li>外门弟子一键托管，内门弟子默认手动</li>
            <li>内门里也能挑几个人单独托管</li>
            <li>事件、继任、兽潮、商城可以分别决定要不要交给托管</li>
          </ul>
        </figure>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
