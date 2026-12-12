const paths={
 dashboard:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 chat:'M21 13a5 5 0 0 1-5 5H9l-6 4V8a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5z M8 9h8M8 13h5',
 invoice:'M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21z M9 8h6M9 12h4',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 9a3 3 0 1 1 4 2.8q-1 .5-1 2 M12 17h.01',
 upload:'M4 15v5h16v-5 M12 15V3m-5 5 5-5 5 5', download:'M4 15v5h16v-5 M12 3v12m-5-5 5 5 5-5',
 arrow:'M4 12h16m-6-6 6 6-6 6',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',down:'m6 9 6 6 6-6',
 search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0M15 15l6 6',
 close:'m6 6 12 12M6 18 18 6',check:'m4 12 5 5L20 6',external:'M6 18 18 6M7 6h11v11',
 filter:'M3 7h5m4 0h9M3 17h9m4 0h5 M12 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M16 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
 calendar:'M4 5h16v16H4z M8 3v4m8-4v4M4 11h16',shield:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6z M8 12l3 3 5-6',
 retry:'M3 10a9 9 0 1 1 1 7M3 4v6h6', spark:'M10 3q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6M16 5h6',
 building:'M4 21V3h11v18M15 9h5v12H2M8 7h3M8 11h3M8 15h3',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 card:'M2 5h20v14H2ZM2 10h20M6 15h3', lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3',
 plus:'M12 4v16M4 12h16', code:'m7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18',
 book:'M3 5q4-3 9 0 5-3 9 0v15q-4-3-9 0-5-3-9 0zM12 5v15',
}
export const icon=(key,size=17)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`
