"use strict";{
    const SUPPORTED_EXTS = ['srt', 'vtt', 'dfxp', 'scc', 'ttml', 'ssa', 'ass']
    const search = SUPPORTED_EXTS.map(x => `*.${x}`).join('|')
    const {h, React, _} = HFS
    const cache = {}
    HFS.onEvent('fileShow', params => {
        const { entry, Component } = params
        if (!HFS.isVideoComponent(Component)) return
        let folderUri = entry.uri
        const i = folderUri.lastIndexOf('/')
        if (i > 0)
            folderUri = folderUri.slice(0, i)
        const noExt = getNoExt(entry)
        const subEntries = HFS.state.list?.filter(x =>
            SUPPORTED_EXTS.includes(x.ext) && x.uri.startsWith(folderUri) && getNoExt(x).startsWith(noExt) )

        function mapEntry(e) {
            let label = getNoExt(e)
            if (label.startsWith(noExt))
                label = label.slice(noExt.length)
            label = label.replace(/^[-. ]+/, '')
            label ||= "unknown"
            return { label, ext: e.ext, name: e.name, src: e.uri + (e.ext === 'vtt' ? '' : '?get=vtt') }
        }

        const btnStyle = { fontSize: 'small' }
        let customIdx = 0
        params.Component = HFS.markVideoComponent(React.forwardRef((props, ref) => {
            const [subs, setSubs] = React.useState(() => subEntries?.map(mapEntry) || [])
            React.useEffect(() => { // copy new subs to the state, only if not already present
                const [listReq, embeddedReq] = cache[entry.uri] ||= [
                    // search for more subs, both useful for subfolders and in case the show was started from a partial list
                    HFS.apiCall('get_file_list', { uri: folderUri, search }).then(res =>
                        res.list.map(x => mapEntry(new HFS.DirEntry(x.n, x)))),
                    fetch(entry.uri + '?get=subtitles')
                        .then(res => res.json())
                        .then(arr => arr.map((x,i) => ({
                            srcLang: x.lang,
                            label: x.title || x.lang || `sub ${i + 1}`,
                            src: entry.uri + '?get=subtitles&idx=' + i,
                        }))).catch(() => [])
                ]
                embeddedReq.then(async embeddedOnes => {
                    const listOnes = await listReq
                    const listMatching = listOnes.filter(e => getNoExt(e).startsWith(noExt))
                    const onlyUseMatching = embeddedOnes.length || listMatching.length
                    const toAdd = embeddedOnes.concat(onlyUseMatching ? listMatching : listOnes)
                    setSubs(was =>
                        was.concat(toAdd.filter(x => !_.some(was, { src: x.src }))) ) // only if not already present
                })
            }, [])
            const ref2 = React.useRef()
            const [font, setFont] = React.useState(100)
            return h(React.Fragment, {},
                h('style', {}, `video::cue { font-size: ${font}% }`),
                h(Component, {
                    ...props,
                    ref(el) {
                        if (ref) ref.current = el // update it
                        ref2.current = el
                        if (!el || el._change_installed) return
                        el.textTracks.addEventListener('change', forceRender)
                        el._change_installed = true
                    }
                },
                    subs.map((x, i) =>
                        h('track', { key: i, kind: 'subtitles', srcLang: x.label, ...x }) )
                ),
                h('div', {
                    style: {
                        display: 'flex', gap: '.3em .5em', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center',
                        padding: '.5em 1em', backgroundColor: 'var(--bg)',
                    }
                },
                    h('div', {}, HFS.t("Subtitles")),
                    subs.map((e, i) =>
                        h(HFS.Btn, {
                            key: i,
                            style: btnStyle,
                            label: e.label,
                            toggled: ref2.current?.textTracks[i]?.mode === 'showing',
                            onClick: () => enable(i)
                        })),
                    h(HFS.Btn, {
                        style: btnStyle,
                        label: HFS.t("Add..."),
                        async onClick() {
                            const s = await HFS.dialogLib.promptDialog(HFS.t("Enter http link to subtitles"))
                            if (!s) return
                            setSubs(was => [ ...was, {
                                default: true,
                                label: "custom " + ++customIdx,
                                src: s + (!s.endsWith('srt') ? '' : '?get=vtt')
                            }])
                        }
                    }),
                    subs.length > 0 && h(HFS.Btn, { style: btnStyle, label: '+', onClick: () => changeFont(+1) }),
                    subs.length > 0 && h(HFS.Btn, { style: btnStyle, label: '–', onClick: () => changeFont(-1) }),
                ),
            )

            function changeFont(dir) {
                setFont(x => x + dir * 10)
            }

            function enable(idx) {
                const t = ref2.current.textTracks[idx]
                t.mode = t.mode === 'showing' ? 'hidden' : 'showing'
                forceRender()
            }

            function forceRender() {
                setSubs(was => [...was])
            }
        }))

        function getNoExt(entry) {
            return entry.name.slice(0, -entry.ext.length-1).toLowerCase()
        }
    })
}
