const assert = require('node:assert/strict')
const test = require('node:test')

test('adds sidecar subtitles when embedded detection fails', async () => {
    let onFileShow
    let renderedSubs
    global.fetch = async () => { throw new Error('FFmpeg unavailable') }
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

        assert.equal(renderedSubs.length, 1)
        assert.equal(renderedSubs[0].src, '/videos/movie.en.srt?get=vtt')
    }
    finally {
        delete global.HFS
        delete global.fetch
    }
})
