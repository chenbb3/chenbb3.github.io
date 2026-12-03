> [!NOTE] 长篇小说 Agent 工程详设系列 · RFC-01
> **所属系列**：[总纲 · 架构蓝图](#/post/long-form-novel-agent-architecture) → **【01 记忆与圣经引擎】** → [02 图编排与总编剧](#/post/novel-spec-02-graph-architect-hitl) → [03 执笔、门禁与审稿循环](#/post/novel-spec-03-writer-guards-critic-loop) → [04 书记官与一致性对账](#/post/novel-spec-04-lorekeeper-canon-reconciler) → [05 评测、追踪与 CLI](#/post/novel-spec-05-evals-observability-cli)
> **目标读者**：实现本模块的工程师或 Coding Agent。读完本文可直接创建目录、落库建表、实现接口并跑通全部 Pytest 验收用例。

---

## 1. 模块边界与交付清单

本模块负责整本小说的**持久化事实状态（Canon）**、**原子事务提交与章节时光机回滚**、**8K Token 优先级上下文裁剪装填**，以及**非阻塞异步风格记忆索引**。

### 负责交付的文件路径

```text
app/memory/
  __init__.py
  schema.sql              # SQLite WAL 建表 DDL（6 张核心表 + 索引）
  models.py               # Pydantic v2 强类型契约（CharacterState / Foreshadowing / CanonDiff / ContextPack）
  canon_store.py          # CanonStore：同步事务读写、幂等提交、级联回滚
  context_packer.py       # ContextPacker：并发 Fan-out + 8K Token 优先级硬裁剪
  style_vector.py         # AsyncStyleIndex：后台队列异步写向量库，永不阻塞主链路
  git_archive.py          # GitArchive：章节 Markdown 落盘与 SHA 记录
tests/memory/
  test_canon_store.py     # 事务、幂等、死人不可复活、级联回滚单测
  test_context_packer.py  # 8K Token 预算硬截断与未登场角色隔离单测
```

### 硬不变量（Invariants，违反即视为实现缺陷）
1. **单写入口**：除 `CanonStore.commit_chapter_atomically()` 与作者显式管理命令外，任何其他模块（尤其是 `SceneWriter` 和 `IndependentCritic`）**只有只读权限**，绝不可直接 `UPDATE` SQLite。
2. **幂等提交**：同一 `idempotency_key` 重复提交必须直接返回既有 `CommitReceipt`，绝不产生双份变更或重复写伏笔。
3. **可逆时光机**：每一次 `commit_chapter_atomically()` 必须在同一 SQLite 事务内写入提交前的完整快照 `before_snapshot_json`，确保任意时刻执行 `rollback_to_before_chapter(k)` 后，数据库状态与写第 $k$ 章前**逐字段一致**。
4. **严格零阻塞**：`AsyncStyleIndex.enqueue()` 写入本地任务队列后立即返回（耗时 $< 5\text{ ms}$），向量模型故障绝不允许导致章节提交失败。

```svg FIG 01 · 模块一（Canon & Memory Engine）读写边界与四层存储隔离架构
<svg viewBox="0 0 680 264" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="s1-arr1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="s1-arr1a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
    <marker id="s1-arr1c" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--cobalt)"/>
    </marker>
  </defs>

  <!-- Left: Callers -->
  <rect x="18" y="20" width="146" height="58" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.3"/>
  <text x="91" y="44" text-anchor="middle" fill="var(--cobalt)" font-size="11.5" font-weight="600">只读调用方</text>
  <text x="91" y="62" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Architect / Writer / Critic</text>

  <rect x="18" y="102" width="146" height="58" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="91" y="126" text-anchor="middle" fill="var(--accent)" font-size="11.5" font-weight="600">唯一写入口</text>
  <text x="91" y="144" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Reconciler / Author CLI</text>

  <rect x="18" y="184" width="146" height="58" rx="8" fill="var(--bg-elevated)" stroke="var(--amber)" stroke-width="1.3"/>
  <text x="91" y="208" text-anchor="middle" fill="var(--amber)" font-size="11.5" font-weight="600">时光机回滚</text>
  <text x="91" y="226" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">rollback_to_before(k)</text>

  <!-- Middle: Core Services -->
  <line x1="164" y1="49" x2="212" y2="49" stroke="var(--cobalt)" stroke-width="1.4" marker-end="url(#s1-arr1c)"/>
  <rect x="218" y="20" width="172" height="58" rx="8" fill="var(--cobalt-soft)" stroke="var(--cobalt)"/>
  <text x="304" y="44" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">ContextPacker</text>
  <text x="304" y="62" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">并发装填 + 8K 硬裁剪</text>

  <line x1="164" y1="131" x2="212" y2="131" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#s1-arr1a)"/>
  <line x1="164" y1="213" x2="212" y2="164" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s1-arr1)"/>
  <rect x="218" y="102" width="172" height="140" rx="8" fill="var(--bg-elevated)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="304" y="128" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">CanonStore (WAL)</text>
  <text x="304" y="150" text-anchor="middle" fill="var(--ink)" font-size="10.5">1. 校验 idempotency_key</text>
  <text x="304" y="170" text-anchor="middle" fill="var(--ink)" font-size="10.5">2. 校验不变量（防死人复活）</text>
  <text x="304" y="190" text-anchor="middle" fill="var(--ink)" font-size="10.5">3. 拍 before_snapshot</text>
  <text x="304" y="210" text-anchor="middle" fill="var(--ink)" font-size="10.5">4. BEGIN IMMEDIATE 提交</text>
  <text x="304" y="230" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">5. 异步投递向量索引任务</text>

  <!-- Right: 3 Physical Stores -->
  <line x1="390" y1="49" x2="444" y2="49" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#s1-arr1)"/>
  <line x1="390" y1="145" x2="444" y2="62" stroke="var(--accent)" stroke-width="1.4" marker-end="url(#s1-arr1a)"/>
  <rect x="450" y="20" width="212" height="64" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.3"/>
  <text x="556" y="43" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">SQLite (canon.db · WAL)</text>
  <text x="556" y="61" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">角色/伏笔/时间轴/快照（强一致）</text>
  <text x="556" y="75" text-anchor="middle" fill="var(--ink-muted)" font-size="9">同步写 · 主键精确查</text>

  <line x1="390" y1="175" x2="444" y2="132" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#s1-arr1)"/>
  <rect x="450" y="100" width="212" height="64" rx="8" fill="var(--bg-elevated)" stroke="var(--emerald)" stroke-width="1.3"/>
  <text x="556" y="123" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">Git Archive (chapters/)</text>
  <text x="556" y="141" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">ch_001.md ~ ch_300.md</text>
  <text x="556" y="155" text-anchor="middle" fill="var(--ink-muted)" font-size="9">原子落盘 + Commit SHA 锚定</text>

  <line x1="390" y1="218" x2="444" y2="212" stroke="var(--ink-muted)" stroke-width="1.3" stroke-dasharray="4 3" marker-end="url(#s1-arr1)"/>
  <rect x="450" y="180" width="212" height="62" rx="8" fill="var(--bg-subtle)" stroke="var(--border-strong)"/>
  <text x="556" y="203" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">Vector Store (Async)</text>
  <text x="556" y="221" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">语感/高光场景（失败静默重试）</text>
  <text x="556" y="234" text-anchor="middle" fill="var(--ink-muted)" font-size="9">仅服务文风，绝不存精确事实</text>
</svg>
```

---

## 2. 完整数据库 Schema（`app/memory/schema.sql`）

启用 `PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;`。以下 6 张表完整覆盖章节、角色、世界规则/关系、伏笔、时间轴与事务快照：

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS books (
    book_id          TEXT PRIMARY KEY,
    title            TEXT NOT NULL,
    genre            TEXT NOT NULL,
    style_charter    TEXT NOT NULL,                 -- 全书风格宪章（静态前缀核心）
    current_volume   INTEGER NOT NULL DEFAULT 1,
    latest_chapter   INTEGER NOT NULL DEFAULT 0,
    created_at       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chapters (
    chapter_id       INTEGER PRIMARY KEY,
    volume_no        INTEGER NOT NULL,
    title            TEXT NOT NULL,
    story_day        INTEGER NOT NULL,
    state            TEXT NOT NULL CHECK (state IN ('DRAFTING','REVIEWING','WAITING_AUTHOR','COMMITTED','STALE')),
    brief_json       TEXT NOT NULL,
    md_path          TEXT,
    summary_short    TEXT,                          -- <= 120 字客观摘要
    word_count       INTEGER NOT NULL DEFAULT 0,
    slop_hits        INTEGER NOT NULL DEFAULT 0,
    cost_usd         REAL NOT NULL DEFAULT 0.0,
    git_sha          TEXT,
    updated_at       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS characters (
    char_id          TEXT PRIMARY KEY,
    name             TEXT NOT NULL,
    aliases_json     TEXT NOT NULL DEFAULT '[]',
    status           TEXT NOT NULL CHECK (status IN ('alive','dead','missing','retired')),
    died_chapter     INTEGER,
    location         TEXT NOT NULL,
    timeline_day     INTEGER NOT NULL DEFAULT 1,
    injuries_json    TEXT NOT NULL DEFAULT '[]',
    inventory_json   TEXT NOT NULL DEFAULT '[]',
    knowledge_json   TEXT NOT NULL DEFAULT '[]',    -- 显式知识边界：角色目前已知/未知的关键秘密
    relationships_json TEXT NOT NULL DEFAULT '{}',  -- {"char_other": "信任度-30，怀疑其泄密"}
    voice_profile    TEXT NOT NULL,                 -- 语言风格：句长、口癖、情绪表达禁忌
    last_updated_ch  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS foreshadowing (
    hook_id            TEXT PRIMARY KEY,
    summary            TEXT NOT NULL,
    planted_chapter    INTEGER NOT NULL,
    due_start_chapter  INTEGER NOT NULL,
    due_end_chapter    INTEGER NOT NULL,
    status             TEXT NOT NULL CHECK (status IN ('PLANTED','HINTED','PAYOFF','DROPPED')),
    payoff_chapter     INTEGER,
    payoff_requirement TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS world_events (
    event_id         INTEGER PRIMARY KEY AUTOINCREMENT,
    chapter_id       INTEGER NOT NULL,
    story_day        INTEGER NOT NULL,
    location         TEXT NOT NULL,
    participants_json TEXT NOT NULL DEFAULT '[]',
    description      TEXT NOT NULL,
    evidence_quote   TEXT NOT NULL                  -- 正文原文摘录，供审计溯源
);

CREATE TABLE IF NOT EXISTS canon_commits (
    commit_id            INTEGER PRIMARY KEY AUTOINCREMENT,
    chapter_id           INTEGER NOT NULL,
    idempotency_key      TEXT NOT NULL UNIQUE,
    before_snapshot_json TEXT NOT NULL,             -- 提交前 characters + foreshadowing 全量快照
    diff_payload_json    TEXT NOT NULL,
    git_sha              TEXT NOT NULL,
    created_at           TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_foreshadow_due ON foreshadowing(status, due_start_chapter, due_end_chapter);
CREATE INDEX IF NOT EXISTS idx_events_ch ON world_events(chapter_id);
CREATE INDEX IF NOT EXISTS idx_commits_ch ON canon_commits(chapter_id);
```

---

## 3. 核心数据契约（`app/memory/models.py`）

使用 Pydantic v2 强校验所有入参。凡是不符合契约的变更提案，在落库前直接抛出 `CanonValidationError`：

```python
from typing import Literal
from pydantic import BaseModel, Field, model_validator


class CharacterPatch(BaseModel):
    char_id: str
    status: Literal["alive", "dead", "missing", "retired"] | None = None
    allow_resurrection: bool = False  # 仅奇幻设定明确允许复活时设为 True
    location: str | None = None
    story_day: int | None = None
    add_injuries: list[str] = Field(default_factory=list)
    heal_injuries: list[str] = Field(default_factory=list)
    add_inventory: list[str] = Field(default_factory=list)
    remove_inventory: list[str] = Field(default_factory=list)
    add_knowledge: list[str] = Field(default_factory=list)
    relationship_updates: dict[str, str] = Field(default_factory=dict)
    evidence_quote: str = Field(min_length=8)


class ForeshadowingPatch(BaseModel):
    hook_id: str
    new_status: Literal["HINTED", "PAYOFF", "DROPPED"]
    evidence_quote: str = Field(min_length=8)


class NewForeshadowing(BaseModel):
    hook_id: str = Field(pattern=r"^hook_[a-z0-9_]+$")
    summary: str
    due_start_chapter: int
    due_end_chapter: int
    payoff_requirement: str
    evidence_quote: str = Field(min_length=8)

    @model_validator(mode="after")
    def check_window(self):
        if self.due_end_chapter < self.due_start_chapter:
            raise ValueError("due_end_chapter must be >= due_start_chapter")
        return self


class CanonDiff(BaseModel):
    chapter_id: int = Field(ge=1)
    story_day: int = Field(ge=1)
    chapter_summary: str = Field(max_length=160)
    character_patches: list[CharacterPatch] = Field(default_factory=list)
    foreshadowing_patches: list[ForeshadowingPatch] = Field(default_factory=list)
    new_foreshadowings: list[NewForeshadowing] = Field(default_factory=list)
    world_events: list[dict] = Field(default_factory=list)
```

---

## 4. 事务提交与级联时光机回滚（`app/memory/canon_store.py`）

```svg FIG 02 · 原子事务提交（幂等锁 + 快照锚点）与章节级联回滚时序
<svg viewBox="0 0 680 226" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="s1-arr2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="s1-arr2a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <!-- Row 1: Commit Sequence -->
  <text x="18" y="22" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PATH A · commit_chapter_atomically() 事务提交（单事务 BEGIN IMMEDIATE）</text>

  <rect x="18" y="32" width="112" height="44" rx="7" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="74" y="51" text-anchor="middle" fill="var(--ink)" font-size="10.5" font-weight="600">1. 查幂等键</text>
  <text x="74" y="66" text-anchor="middle" fill="var(--ink-muted)" font-size="9">已存在直接返回</text>
  <line x1="130" y1="54" x2="148" y2="54" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s1-arr2)"/>

  <rect x="154" y="32" width="118" height="44" rx="7" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="213" y="51" text-anchor="middle" fill="var(--cobalt)" font-size="10.5" font-weight="600">2. 拍全量快照</text>
  <text x="213" y="66" text-anchor="middle" fill="var(--ink-muted)" font-size="9">before_snapshot</text>
  <line x1="272" y1="54" x2="290" y2="54" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s1-arr2)"/>

  <rect x="296" y="32" width="118" height="44" rx="7" fill="var(--bg-elevated)" stroke="var(--accent)"/>
  <text x="355" y="51" text-anchor="middle" fill="var(--accent)" font-size="10.5" font-weight="600">3. 校验不变量</text>
  <text x="355" y="66" text-anchor="middle" fill="var(--ink-muted)" font-size="9">禁死人复活/倒流</text>
  <line x1="414" y1="54" x2="432" y2="54" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s1-arr2)"/>

  <rect x="438" y="32" width="108" height="44" rx="7" fill="var(--emerald-soft)" stroke="var(--emerald)"/>
  <text x="492" y="51" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="600">4. 事务落库</text>
  <text x="492" y="66" text-anchor="middle" fill="var(--ink-muted)" font-size="9">SQL + Git SHA</text>
  <line x1="546" y1="54" x2="564" y2="54" stroke="var(--ink-muted)" stroke-width="1.4" stroke-dasharray="3 2" marker-end="url(#s1-arr2)"/>

  <rect x="570" y="32" width="92" height="44" rx="7" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="616" y="51" text-anchor="middle" fill="var(--ink)" font-size="10.5" font-weight="600">5. 异步队列</text>
  <text x="616" y="66" text-anchor="middle" fill="var(--ink-muted)" font-size="9">向量语感索引</text>

  <!-- Row 2: Rollback Sequence -->
  <text x="18" y="114" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PATH B · rollback_to_before_chapter(k) 级联时光机回滚（改写历史章节必用）</text>

  <rect x="18" y="126" width="144" height="48" rx="7" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="90" y="147" text-anchor="middle" fill="var(--ink)" font-size="10.5" font-weight="600">1. 取 Ch.k 最早 Commit</text>
  <text x="90" y="163" text-anchor="middle" fill="var(--ink-muted)" font-size="9">读取 before_snapshot</text>
  <line x1="162" y1="150" x2="184" y2="150" stroke="var(--accent)" stroke-width="1.4" marker-end="url(#s1-arr2a)"/>

  <rect x="190" y="126" width="152" height="48" rx="7" fill="var(--accent-soft)" stroke="var(--accent)"/>
  <text x="266" y="147" text-anchor="middle" fill="var(--accent)" font-size="10.5" font-weight="600">2. 全量覆写状态表</text>
  <text x="266" y="163" text-anchor="middle" fill="var(--ink-muted)" font-size="9">还原 characters &amp; hooks</text>
  <line x1="342" y1="150" x2="364" y2="150" stroke="var(--accent)" stroke-width="1.4" marker-end="url(#s1-arr2a)"/>

  <rect x="370" y="126" width="146" height="48" rx="7" fill="var(--bg-elevated)" stroke="var(--amber)"/>
  <text x="443" y="147" text-anchor="middle" fill="var(--amber)" font-size="10.5" font-weight="600">3. 清理 Ch.≥k 事件</text>
  <text x="443" y="163" text-anchor="middle" fill="var(--ink-muted)" font-size="9">删 world_events / commits</text>
  <line x1="516" y1="150" x2="538" y2="150" stroke="var(--accent)" stroke-width="1.4" marker-end="url(#s1-arr2a)"/>

  <rect x="544" y="126" width="118" height="48" rx="7" fill="var(--ink)"/>
  <text x="603" y="147" text-anchor="middle" fill="var(--bg)" font-size="10.5" font-weight="600">4. 标为 STALE</text>
  <text x="603" y="163" text-anchor="middle" fill="var(--bg)" font-size="9" opacity="0.8">同步清理向量索引</text>

  <rect x="18" y="188" width="644" height="26" rx="5" fill="var(--bg-subtle)"/>
  <text x="340" y="205" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">回滚保证：任何失败自动 ROLLBACK；不会删除 Git 历史正文文件，作者随时可对比旧版草稿</text>
</svg>
```

### 核心实现代码（可直接运行）

```python
import json
import sqlite3
from datetime import datetime, timezone
from app.memory.models import CanonDiff


class CanonInvariantError(RuntimeError):
    """违反世界圣经硬不变量（如死人复活、时间倒流、扣除未持有物品）"""


class CanonStore:
    def __init__(self, db_path: str):
        self.db_path = db_path

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def _dump_snapshot(self, conn: sqlite3.Connection) -> str:
        chars = [dict(r) for r in conn.execute("SELECT * FROM characters ORDER BY char_id")]
        hooks = [dict(r) for r in conn.execute("SELECT * FROM foreshadowing ORDER BY hook_id")]
        return json.dumps({"characters": chars, "foreshadowing": hooks}, ensure_ascii=False)

    def commit_chapter_atomically(
        self,
        diff: CanonDiff,
        md_path: str,
        word_count: int,
        slop_hits: int,
        cost_usd: float,
        git_sha: str,
        idempotency_key: str,
    ) -> dict:
        now = datetime.now(timezone.utc).isoformat()
        conn = self._connect()
        try:
            conn.execute("BEGIN IMMEDIATE;")

            # 1. 幂等检查：重复请求直接返回既有回执
            existing = conn.execute(
                "SELECT commit_id, chapter_id, git_sha FROM canon_commits WHERE idempotency_key = ?",
                (idempotency_key,),
            ).fetchone()
            if existing:
                conn.execute("COMMIT;")
                return {"status": "idempotent_replay", **dict(existing)}

            # 2. 拍摄提交前全量快照，作为时光机回滚锚点
            before_snap = self._dump_snapshot(conn)

            # 3. 应用角色状态补丁并校验硬不变量
            for patch in diff.character_patches:
                row = conn.execute("SELECT * FROM characters WHERE char_id = ?", (patch.char_id,)).fetchone()
                if not row:
                    raise CanonInvariantError(f"UNKNOWN_CHARACTER:{patch.char_id}")
                if row["status"] == "dead" and patch.status == "alive" and not patch.allow_resurrection:
                    raise CanonInvariantError(f"ILLEGAL_RESURRECTION:{patch.char_id}")
                if patch.story_day is not None and patch.story_day < row["timeline_day"]:
                    raise CanonInvariantError(f"TIMELINE_REGRESSION:{patch.char_id}")

                injuries = set(json.loads(row["injuries_json"]))
                injuries.update(patch.add_injuries)
                injuries.difference_update(patch.heal_injuries)

                inv = list(json.loads(row["inventory_json"]))
                for item in patch.remove_inventory:
                    if item not in inv:
                        raise CanonInvariantError(f"ITEM_NOT_OWNED:{patch.char_id}:{item}")
                    inv.remove(item)
                inv.extend(patch.add_inventory)

                knowledge = list(dict.fromkeys(json.loads(row["knowledge_json"]) + patch.add_knowledge))
                rels = json.loads(row["relationships_json"])
                rels.update(patch.relationship_updates)

                new_status = patch.status or row["status"]
                died_ch = diff.chapter_id if (new_status == "dead" and row["died_chapter"] is None) else row["died_chapter"]

                conn.execute(
                    """
                    UPDATE characters
                    SET status=?, died_chapter=?, location=?, timeline_day=?,
                        injuries_json=?, inventory_json=?, knowledge_json=?,
                        relationships_json=?, last_updated_ch=?
                    WHERE char_id=?
                    """,
                    (
                        new_status,
                        died_ch,
                        patch.location or row["location"],
                        patch.story_day or diff.story_day,
                        json.dumps(sorted(injuries), ensure_ascii=False),
                        json.dumps(inv, ensure_ascii=False),
                        json.dumps(knowledge, ensure_ascii=False),
                        json.dumps(rels, ensure_ascii=False),
                        diff.chapter_id,
                        patch.char_id,
                    ),
                )

            # 4. 更新伏笔账本 & 新增伏笔
            for hp in diff.foreshadowing_patches:
                payoff_ch = diff.chapter_id if hp.new_status == "PAYOFF" else None
                cur = conn.execute(
                    "UPDATE foreshadowing SET status=?, payoff_chapter=COALESCE(?, payoff_chapter) WHERE hook_id=?",
                    (hp.new_status, payoff_ch, hp.hook_id),
                )
                if cur.rowcount == 0:
                    raise CanonInvariantError(f"UNKNOWN_HOOK:{hp.hook_id}")

            for nh in diff.new_foreshadowings:
                conn.execute(
                    """
                    INSERT INTO foreshadowing(hook_id, summary, planted_chapter, due_start_chapter,
                        due_end_chapter, status, payoff_requirement)
                    VALUES (?, ?, ?, ?, ?, 'PLANTED', ?)
                    """,
                    (nh.hook_id, nh.summary, diff.chapter_id, nh.due_start_chapter, nh.due_end_chapter, nh.payoff_requirement),
                )

            # 5. 写入章节终态 & 快照提交日志
            conn.execute(
                """
                UPDATE chapters
                SET state='COMMITTED', md_path=?, summary_short=?, word_count=?,
                    slop_hits=?, cost_usd=?, git_sha=?, updated_at=?
                WHERE chapter_id=?
                """,
                (md_path, diff.chapter_summary, word_count, slop_hits, cost_usd, git_sha, now, diff.chapter_id),
            )
            cur = conn.execute(
                """
                INSERT INTO canon_commits(chapter_id, idempotency_key, before_snapshot_json, diff_payload_json, git_sha, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (diff.chapter_id, idempotency_key, before_snap, diff.model_dump_json(), git_sha, now),
            )
            conn.execute("COMMIT;")
            return {"status": "committed", "commit_id": cur.lastrowid, "chapter_id": diff.chapter_id, "git_sha": git_sha}
        except Exception:
            conn.execute("ROLLBACK;")
            raise
        finally:
            conn.close()

    def rollback_to_before_chapter(self, target_chapter_id: int) -> dict:
        conn = self._connect()
        try:
            conn.execute("BEGIN IMMEDIATE;")
            anchor = conn.execute(
                "SELECT before_snapshot_json FROM canon_commits WHERE chapter_id = ? ORDER BY commit_id ASC LIMIT 1",
                (target_chapter_id,),
            ).fetchone()
            if not anchor:
                raise CanonInvariantError(f"NO_SNAPSHOT_FOR_CHAPTER:{target_chapter_id}")

            snap = json.loads(anchor["before_snapshot_json"])
            conn.execute("DELETE FROM characters;")
            for c in snap["characters"]:
                cols = ",".join(c.keys())
                qs = ",".join("?" for _ in c)
                conn.execute(f"INSERT INTO characters({cols}) VALUES ({qs})", list(c.values()))

            conn.execute("DELETE FROM foreshadowing;")
            for h in snap["foreshadowing"]:
                cols = ",".join(h.keys())
                qs = ",".join("?" for _ in h)
                conn.execute(f"INSERT INTO foreshadowing({cols}) VALUES ({qs})", list(h.values()))

            conn.execute("DELETE FROM world_events WHERE chapter_id >= ?", (target_chapter_id,))
            conn.execute("DELETE FROM canon_commits WHERE chapter_id >= ?", (target_chapter_id,))
            stale = conn.execute(
                "UPDATE chapters SET state = 'STALE' WHERE chapter_id >= ?",
                (target_chapter_id,),
            ).rowcount
            conn.execute("COMMIT;")
            return {"rolled_back_before": target_chapter_id, "chapters_marked_stale": stale}
        except Exception:
            conn.execute("ROLLBACK;")
            raise
        finally:
            conn.close()
```

---

## 5. 8K Token 优先级裁剪算法（`app/memory/context_packer.py`）

当某章登场角色多达 8 人或到期伏笔超过 6 条时，盲目拼接会导致上下文突破 8K 触发衰减。`ContextPacker` 必须按**严格优先级瀑布**分配预算——**低优先级内容优先裁剪，绝不裁掉风格宪章、本章细纲与登场角色硬事实**：

```svg FIG 03 · ContextPacker 8,000 Token 硬预算优先级裁剪瀑布
<svg viewBox="0 0 680 184" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="18" y="16" width="644" height="32" rx="6" fill="var(--ink)"/>
  <text x="340" y="36" text-anchor="middle" fill="var(--bg)" font-family="JetBrains Mono, monospace" font-size="10.5">PRIORITY ORDER · P0 不可裁 → P1 精简字段 → P2 截断字数 → P3 溢出丢弃（硬上限 = 8,000 Tokens）</text>

  <rect x="18" y="60" width="152" height="106" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="30" y="82" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">P0 · 绝不裁剪</text>
  <text x="30" y="102" fill="var(--ink)" font-size="10.5">• 全书风格宪章</text>
  <text x="30" y="120" fill="var(--ink)" font-size="10.5">• 本章细纲 Beats</text>
  <text x="30" y="138" fill="var(--ink)" font-size="10.5">• 主角/反派核心状态</text>
  <text x="30" y="156" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">保底 3,400 tok</text>

  <rect x="182" y="60" width="152" height="106" rx="8" fill="var(--cobalt-soft)" stroke="var(--cobalt)" stroke-width="1.3"/>
  <text x="194" y="82" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">P1 · 必留可压缩</text>
  <text x="194" y="102" fill="var(--ink)" font-size="10.5">• 其余登场配角状态</text>
  <text x="194" y="120" fill="var(--ink)" font-size="10.5">• 到期/超期伏笔项</text>
  <text x="194" y="138" fill="var(--ink)" font-size="10.5">• 仅留近 10 条知识</text>
  <text x="194" y="156" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">上限 2,000 tok</text>

  <rect x="346" y="60" width="152" height="106" rx="8" fill="var(--emerald-soft)" stroke="var(--emerald)" stroke-width="1.3"/>
  <text x="358" y="82" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">P2 · 按尾截断</text>
  <text x="358" y="102" fill="var(--ink)" font-size="10.5">• 上 1 章结尾原文</text>
  <text x="358" y="120" fill="var(--ink)" font-size="10.5">• 近 3 章百字摘要</text>
  <text x="358" y="138" fill="var(--ink)" font-size="10.5">• 满额则从旧往新裁</text>
  <text x="358" y="156" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">上限 1,600 tok</text>

  <rect x="510" y="60" width="152" height="106" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="522" y="82" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">P3 · 弹性丢弃</text>
  <text x="522" y="102" fill="var(--ink)" font-size="10.5">• 向量语感样例</text>
  <text x="522" y="120" fill="var(--ink)" font-size="10.5">• 历史高光描写</text>
  <text x="522" y="138" fill="var(--ink)" font-size="10.5">• 余额不足直接降级</text>
  <text x="522" y="156" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">上限 1,000 tok</text>
</svg>
```

---

## 6. 自动化验收测试规格（Coding Agent 可直接 TDD）

实现完成后，运行 `pytest tests/memory/ -v`，以下 6 项测试必须 100% 变绿：

| 测试用例 ID | 构造输入与操作 | 断言验收标准 |
| :--- | :--- | :--- |
| `test_idempotent_commit` | 使用相同 `idempotency_key` 连续提交第 5 章两次 | 第二次返回 `status == "idempotent_replay"`，`canon_commits` 行数仍为 `1` |
| `test_illegal_resurrection_blocked` | 角色 `status='dead'` 后提交 `status='alive'` 且 `allow_resurrection=False` | 抛出 `CanonInvariantError("ILLEGAL_RESURRECTION:...")`，整个事务回滚 |
| `test_item_conservation_enforced` | 尝试 `remove_inventory=["玉佩"]`，但角色当前未持有 | 抛出 `CanonInvariantError("ITEM_NOT_OWNED:...")`，数据库零脏写 |
| `test_cascade_rollback_exact_match` | 连续提交 Ch.1 → Ch.2 → Ch.3 后调用 `rollback_to_before_chapter(2)` | `characters` 与 `foreshadowing` 与 Ch.1 刚提交后完全相等；Ch.2/3 标为 `STALE` |
| `test_context_pack_excludes_offstage` | 库内有 30 个角色，本章细纲仅含 3 人 | 返回的 `cast_canon` 长度严格等于 `3`，且总 Token 估算 `<= 8000` |
| `test_async_vector_failure_non_blocking` | 注入必然抛异常的 Mock `VectorStore` 并执行完章提交 | SQL 提交照常返回 `committed`，后台队列记录失败重试但不抛异常 |
