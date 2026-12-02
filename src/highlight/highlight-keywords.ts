/**
 * @fullstacked/docs - Keyword and built-in type tables of the syntax highlighter
 * (lib/highlight.ts). Kept apart from the rules so each language list stays easy to extend.
 */

const words = (list: string): string[] => list.trim().split(/\s+/);

export const TS_KEYWORDS = words(`
    abstract as async await break case catch class const continue debugger declare default
    delete do else enum export extends false finally for from function get if implements import
    in infer instanceof interface is keyof let new null of private protected public readonly
    return satisfies set static super switch this throw true try type typeof undefined var void
    while with yield
`);

export const TS_TYPES = words(`
    string number boolean any unknown never object bigint symbol
`);

export const PYTHON_KEYWORDS = words(`
    and as assert async await break class continue def del elif else except False finally for
    from global if import in is lambda None nonlocal not or pass raise return True try while
    with yield match case self
`);

export const PYTHON_TYPES = words(`
    int str float bool list dict set tuple bytes bytearray object complex frozenset
`);

export const GO_KEYWORDS = words(`
    break case chan const continue default defer else fallthrough for func go goto if import
    interface map package range return select struct switch type var nil true false iota
`);

export const GO_TYPES = words(`
    string byte rune bool error any int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64
    uintptr float32 float64 complex64 complex128
`);

/** Shell commands and builtins (cURL samples, scripts, Dockerfile RUN lines). */
export const BASH_KEYWORDS = words(`
    curl printf openssl sed export if then fi echo else elif for while until do done case esac
    function return local set unset source cd ls cat grep awk git npm npx node docker sudo
    mkdir rm cp mv chmod chown tar wget exit readonly shift trap eval exec test redis-cli
    psql mongosh fullstacked
`);

export const SQL_KEYWORDS = words(`
    select from where and or not in is null like ilike between exists insert into values update
    set delete create table view index unique primary key foreign references on drop alter add
    column constraint default join inner left right full outer cross natural using group by
    order asc desc having limit offset distinct union all intersect except as case when then
    else end returning with recursive begin commit rollback transaction grant revoke to if
    cascade restrict true false truncate explain analyze schema database sequence trigger
    function returns language do nulls first last over partition window filter conflict
    nothing lateral
`);

export const SQL_TYPES = words(`
    int integer bigint smallint serial bigserial text varchar char character boolean bool date
    time timestamp timestamptz interval uuid json jsonb numeric decimal real double precision
    float bytea inet cidr money xml tsvector
`);

export const YAML_KEYWORDS = words(`true false null yes no on off True False Null TRUE FALSE`);

/** `\b(?:a|b|c)\b` for a word list (entries are plain identifiers, hyphens allowed). */
export function wordPattern(list: string[]): string {
    const escaped = list.map((w) => w.replace(/[-]/g, "\\-"));
    return String.raw`(?<![\w$-])(?:${escaped.join("|")})(?![\w$-])`;
}
