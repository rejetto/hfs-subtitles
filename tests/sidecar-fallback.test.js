const assert = require('node:assert/strict')
const test = require('node:test')

for (const { name, embedded, expectedLabels } of [
    { name: 'adds sidecar subtitles when embedded detection fails', expectedLabels: ['en'] },
    {
        name: 'uses embedded subtitle languages when titles are missing',
        embedded: [{ lang: 'ita' }, { lang: 'eng' }],
        expectedLabels: ['ita', 'eng', 'en'],
    },
    {
        name: 'keeps embedded titles and numbers tracks with no metadata',
        embedded: [{ title: 'Italian commentary', lang: 'ita' }, {}, { title: '', lang: '' }],
        expectedLabels: ['Italian commentary', 'sub 2', 'sub 3', 'en'],
    },
]) test(name, async () => {
    let onFileShow
    let renderedSubs
    global.fetch = async () => {
        if (!embedded) throw new Error('FFmpeg unavailable')
        return { json: async () => embedded }
    }
    global.HFS = {
        state: { list: [] },
        onEvent: (_, callback) => onFileShow = callback,
        isVideoComponent: () => true,
        markVideoComponent: component => component,
        apiCall: async () => ({ list: [{
            n: 'movie.en.srt', name: 'movie.en.srt', ext: 'srt', uri: '/videos/movie.en.srt',
        }] }),
        DirEntry: class { constructor(_, values) { Object.assign(this, values) } },
        _: { some: (values, wanted) => values.some(value => value.src === wanted.src) },
        React: {
            Fragment: 'fragment',
            forwardRef: component => component,
            useEffect: effect => effect(),
            useRef: () => ({ current: null }),
            useState(initial) {
                let value = typeof initial === 'function' ? initial() : initial
                return [value, update => {
                    value = typeof update === 'function' ? update(value) : update
                    if (Array.isArray(value)) renderedSubs = value
                }]
            },
        },
        h: () => null,
        t: value => value,
        Btn() {},
        dialogLib: {},
    }
    delete require.cache[require.resolve('../dist/public/main.js')]

    try {
        require('../dist/public/main.js')
        const params = {
            entry: { uri: '/videos/movie.mp4', name: 'movie.mp4', ext: 'mp4' },
            Component() {},
        }
        onFileShow(params)
        params.Component({}, { current: null })
        await new Promise(setImmediate)

        assert.deepEqual(renderedSubs.map(sub => sub.label), expectedLabels)
        assert.equal(renderedSubs.at(-1).src, '/videos/movie.en.srt?get=vtt')
        for (const [i, sub] of renderedSubs.slice(0, embedded?.length || 0).entries()) {
            assert.equal(sub.srcLang, embedded[i].lang)
            assert.equal(sub.src, '/videos/movie.mp4?get=subtitles&idx=' + i)
        }
    }
    finally {
        delete global.HFS
        delete global.fetch
    }
})
