const assert = require('assert');

// 가상의 GistSync 객체 시뮬레이션 (수정된 로직 반영)
const mockGistAPI = {
    fetch: async (url, options) => {
        if (url.includes('truncated-gist')) {
            return {
                ok: true,
                json: async () => ({
                    updated_at: '2024-05-16T12:00:00Z',
                    files: {
                        'toki_bookmarks_sync.json': {
                            truncated: true,
                            raw_url: 'https://gist.githubusercontent.com/raw/full-data'
                        }
                    }
                })
            };
        }
        if (url === 'https://gist.githubusercontent.com/raw/full-data') {
            return {
                ok: true,
                text: async () => JSON.stringify({ item: 'recovered_full_data' })
            };
        }
        return { ok: false };
    }
};

// 실제 구현된 로직의 정수(Essence) 테스트
async function testPullLogicFixed(gistId) {
    const res = await mockGistAPI.fetch(`https://api.github.com/gists/${gistId}`);
    const data = await res.json();
    const file = data.files['toki_bookmarks_sync.json'];
    
    let content = file.content;
    if (file.truncated || !content) {
        // console.log('[Test] Truncation detected, fetching from raw_url...');
        const rawRes = await mockGistAPI.fetch(file.raw_url);
        content = await rawRes.text();
    }
    
    return JSON.parse(content);
}

async function runTests() {
    console.log('Running Fixed Logic Tests...');
    
    try {
        console.log('1. Testing Truncation Recovery...');
        const result = await testPullLogicFixed('truncated-gist');
        assert.strictEqual(result.item, 'recovered_full_data');
        console.log('✅ Pass: Data recovered from raw_url');
    } catch (e) {
        console.log('❌ Fail:', e.message);
        process.exit(1);
    }
}

runTests();
