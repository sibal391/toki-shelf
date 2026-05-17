# Cross-Device Gist Sync Conflict Resolution Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 다른 기기에서 삭제되어 Gist 원격 데이터에서 빠진 북마크가 로컬 PC에 성공적으로 반영(삭제)되지 않고 계속 복원되던 양방향 동기화 버그를 해결합니다.

**Architecture:** 
1. **LWW (Last Write Wins) 삭제 검출**: `GistSync.pull` 로직을 개선하여 원격 Gist(`remoteData`)에는 없으나 로컬(`localData`)에 존재하는 항목들을 순회합니다. 
   해당 항목의 최종 활동 시각(`localTime = TokiUtils.getEffectiveTime(item)`)이 마지막 성공 동기화 시각(`lastSyncAt = SYNC_AT_KEY`)보다 이전(`localTime < lastSyncAt`)이면 원격에서 삭제된 것으로 간주해 로컬 데이터에서도 삭제(`delete merged[key]`)합니다. 만약 이후(`localTime >= lastSyncAt`)라면 마지막 동기화 이후 이 로컬 기기에서 새로 추가한 항목이므로 보존합니다.
2. **동기화 시각 업데이트 보장**: `GistSync.push` 성공 시에도 `SYNC_AT_KEY`(`toki_last_sync_at`)를 현재 시간(`Date.now().toString()`)으로 기록해 동기화 기준점이 지속적으로 유지되도록 보장합니다.

**Tech Stack:** Vanilla JavaScript (ES6+), Tampermonkey/Greasemonkey API (GM_xmlhttpRequest), LocalStorage

---

### Task 1: GistSync.pull 및 push 로직 개선

**Files:**
- Modify: `scripts/toki_mark.user.js`
- Test: `scripts/toki_mark.user.js` 내부 임시 테스트 베드 또는 브라우저 콘솔

**Step 1: Write the failing test (또는 검증 스크립트)**
로직 수정 전, GistSync의 동기화 병합 로직을 독립적으로 테스트할 수 있도록 브라우저 콘솔용 Mocking 테스트 스크립트를 작성합니다.
이 테스트는 마지막 동기화 시각(`SYNC_AT_KEY = 1000`)인 상태에서,
- 원격에는 없지만 로컬에만 있는 아이템 중 `addedAt = 500` (과거 아이템) -> **삭제되어야 함**
- 원격에는 없지만 로컬에만 있는 아이템 중 `addedAt = 1500` (신규 아이템) -> **보존되어야 함**
을 검증합니다.

```javascript
// Test Runner / Assertions for 브라우저 콘솔 검증
(function testSyncConflictResolution() {
    console.log("=== Running Sync Conflict Resolution Tests ===");
    
    // 1. Mock LocalStorage Setup
    const mockSyncKey = 'toki_last_sync_at_test';
    const mockStorageKey = 'toki_local_bookmarks_v9_test';
    localStorage.setItem(mockSyncKey, '1000'); // lastSyncAt = 1000
    
    const mockLocalData = {
        "work_deleted_remote": { addedAt: 500, title: "삭제대상" }, // lastSyncAt(1000)보다 이전 -> 삭제되어야 함
        "work_new_local": { addedAt: 1500, title: "보존대상" },      // lastSyncAt(1000)보다 이후 -> 보존되어야 함
        "work_both": { addedAt: 500, title: "양쪽존재" }
    };
    
    const mockRemoteData = {
        "work_both": { addedAt: 500, title: "양쪽존재" },
        "work_new_remote": { addedAt: 800, title: "원격신규" }
    };
    
    // 2. Run merging logic (수정 예정인 toki_mark.user.js의 pull 핵심 로직을 적용해 테스트)
    let merged = { ...mockLocalData };
    const lastSyncAt = parseInt(localStorage.getItem(mockSyncKey) || '0');
    
    // [원격 기준 병합]
    for (const [key, remoteItem] of Object.entries(mockRemoteData)) {
        const localItem = mockLocalData[key];
        if (!localItem) {
            merged[key] = remoteItem;
        } else {
            const remoteTime = Math.max(remoteItem.addedAt || 0);
            const localTime = Math.max(localItem.addedAt || 0);
            if (remoteTime > localTime) {
                merged[key] = remoteItem;
            }
        }
    }
    
    // [원격 삭제 기준 반영 - FIX TARGET]
    for (const [key, localItem] of Object.entries(mockLocalData)) {
        if (!(key in mockRemoteData)) {
            const localTime = Math.max(localItem.addedAt || 0);
            if (lastSyncAt > 0 && localTime < lastSyncAt) {
                delete merged[key]; // 원격에서 지워졌으므로 로컬에서도 지움
            }
        }
    }
    
    // 3. Assertions
    const assert = (cond, msg) => console.log(cond ? `✅ PASS: ${msg}` : `❌ FAIL: ${msg}`);
    
    assert(!("work_deleted_remote" in merged), "work_deleted_remote should be DELETED");
    assert("work_new_local" in merged, "work_new_local should be KEPT");
    assert("work_both" in merged, "work_both should be KEPT");
    assert("work_new_remote" in merged, "work_new_remote should be ADDED from remote");
    
    // Cleanup
    localStorage.removeItem(mockSyncKey);
    console.log("=== Tests Completed ===");
})();
```

**Step 2: Run test to verify it fails**
현재 코드는 원격 삭제 기준 반영 로직([FIX TARGET])이 아예 존재하지 않습니다. 따라서 `testSyncConflictResolution`을 수정 전 코드 상태에서 돌릴 경우:
`❌ FAIL: work_deleted_remote should be DELETED` 에러가 발생함을 확인합니다.

**Step 3: Write minimal implementation**
`scripts/toki_mark.user.js`의 `GistSync.pull` 함수와 `GistSync.push` 함수를 다음과 같이 수정합니다.

`GistSync.pull` (line 373~403 부근):
```javascript
                const remoteData = JSON.parse(content);
                const remoteUpdatedAt = data.updated_at;

                const localData = getBookmarks();
                let merged = { ...localData };
                let hasChanges = false;

                // 1. 원격 기준으로 추가 및 최신 데이터 덮어쓰기
                for (const [key, remoteItem] of Object.entries(remoteData)) {
                    const localItem = localData[key];
                    if (!localItem) {
                        merged[key] = remoteItem;
                        hasChanges = true;
                    } else {
                        const remoteTime = TokiUtils.getEffectiveTime(remoteItem);
                        const localTime = TokiUtils.getEffectiveTime(localItem);

                        if (remoteTime > localTime) {
                            merged[key] = remoteItem;
                            hasChanges = true;
                        }
                    }
                }

                // 2. [LWW 기반 원격 삭제 감지] 로컬에만 있고 원격에 없는 데이터 필터링
                const lastSyncAt = parseInt(localStorage.getItem(SYNC_AT_KEY) || '0');
                for (const [key, localItem] of Object.entries(localData)) {
                    if (!(key in remoteData)) {
                        const localTime = TokiUtils.getEffectiveTime(localItem);
                        // 마지막 성공적인 동기화 시점 이전에 생성/변경된 데이터이나 원격에 없는 것은 다른 기기에서 삭제된 것으로 간주
                        if (lastSyncAt > 0 && localTime < lastSyncAt) {
                            delete merged[key];
                            hasChanges = true;
                        }
                    }
                }

                if (hasChanges) saveBookmarks(merged, { silent: true });
                
                localStorage.setItem(REMOTE_AT_KEY, remoteUpdatedAt);
                localStorage.setItem(SYNC_AT_KEY, Date.now().toString());
                return true;
```

`GistSync.push` (line 442~451 부근):
```javascript
                    const data = await self.request({
                        method: 'PATCH',
                        url: `https://api.github.com/gists/${self.getGistId()}`,
                        data: { files: { 'toki_bookmarks_sync.json': { content: JSON.stringify(getBookmarks()) } } }
                    });
                    localStorage.setItem(REMOTE_AT_KEY, data.updated_at);
                    localStorage.setItem(SYNC_AT_KEY, Date.now().toString()); // [추가] 성공적인 push 완료 시점에도 로컬 동기화 시각 동시 갱신
                    localStorage.setItem(DIRTY_KEY, '0');
                    localStorage.setItem('toki_last_push_time', Date.now().toString());
                    if (isManual) TokiUI.toast('✅ 업로드 완료!', 'success');
```

**Step 4: Run test to verify it passes**
코드를 반영한 후, 작성한 Mocking 테스트 스크립트(`testSyncConflictResolution`)를 콘솔 혹은 스크립트 실행으로 동작시켜 모든 `✅ PASS` 출력을 검증합니다.

**Step 5: Commit**
```bash
git add scripts/toki_mark.user.js
git commit -m "fix(sync): implement LWW-based remote bookmark deletion propagation and ensure SYNC_AT_KEY updates on push"
```

---

### Task 2: Architectural Document (project_map.md) Synchronization

**Files:**
- Modify: `project_map.md`

**Step 1: Write documentation update**
프로젝트 맵의 동기화 유지보수 항목에 이번에 개선한 LWW 기반 Tombstone-less 양방향 북마크 삭제 동기화 알고리즘에 대한 설명을 추가합니다.

**Step 2: Commit**
```bash
git add project_map.md
git commit -m "docs: document tombstone-less LWW bookmark deletion synchronization logic in project_map.md"
```
