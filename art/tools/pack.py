# 第二版贴图压缩：把 art/ 里清单用到的图压成 256 色带透明的调色板 PNG，放进缓存目录 art/.packed/（不进仓库）。
# 原图不动，格式不变（还是 PNG），页面加载的代码不用改。
#
#   python art/tools/pack.py                 从标准输入读一个 JSON 数组：要压的图，路径相对 art/（build.mjs 这样调）
#   python art/tools/pack.py a.png b.png     或者直接在命令行给路径（相对 art/）
#
# 标准输出：一个 JSON 对象 {相对路径: 缓存里的相对路径或 null}。null 表示这张照原图拷（在 KEEP 里，或者压完反而更大）。
# 只压新的和改过的：缓存目录里的 index.json 记着每张原图的 sha1，没变就不重压。
# 缺 PIL 时退出码 3，build.mjs 照旧拷原图并打一行提示。有 numpy 时再细化调色板（见 refine）。
import hashlib
import json
import os
import sys

try:
    from PIL import Image
except Exception:  # noqa: BLE001
    sys.stderr.write('pack.py: no PIL\n')
    sys.exit(3)
try:
    import numpy as np
except Exception:  # noqa: BLE001
    np = None

FASTOCTREE = getattr(getattr(Image, 'Quantize', None), 'FASTOCTREE', 2)  # 老版本的 PIL 没有这两个枚举，直接用数值
NO_DITHER = getattr(getattr(Image, 'Dither', None), 'NONE', 0)

ART = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
CACHE = os.path.join(ART, '.packed')
INDEX = os.path.join(CACHE, 'index.json')
VERSION = 3 if np is not None else 1  # 压法变了就加一，缓存全部重压（有没有 numpy 压出来不一样）

# 压了会露馅的图（色带、边缘发硬），照原图拷。路径相对 art/，用正斜杠。
KEEP = set()


def sha1(p):
    h = hashlib.sha1()
    with open(p, 'rb') as f:
        h.update(f.read())
    return h.hexdigest()


def refine(im, q, iters=8):
    """八叉树的调色板偏灰：大片的肤色、渐变会被并进几个灰调的格子里（主程、专家、军师的脸压完发灰、腮红没了）。
    用八叉树的结果做起点，在看得见的像素上跑几轮 k-means（Lloyd）把 255 个颜色挪到像素真正扎堆的地方，
    第 256 个留给全透明。不加抖动，还是 256 色带透明的调色板 PNG。没有 numpy 时不细化。"""
    if np is None:
        return q
    A = np.asarray(im, dtype=np.float32).reshape(-1, 4)
    vis = A[:, 3] > 0
    X = A[vis]
    if len(X) < 512:
        return q
    pal = np.asarray(q.getpalette('RGBA')[:256 * 4], dtype=np.float32).reshape(-1, 4)
    used = np.unique(np.asarray(q).reshape(-1)[vis])
    C = pal[used][:255]
    wa = np.array([1, 1, 1, 2], dtype=np.float32)  # 透明度差一级按两倍算：边缘的半透明不糊成一片

    def assign(C, X):
        lab = np.empty(len(X), dtype=np.intp)  # 32 位的 python 上 bincount 只认 intp
        dm = np.empty(len(X), dtype=np.float32)
        cc = (C * C * wa).sum(1)
        for i in range(0, len(X), 8192):  # 分块算距离，省内存
            x = X[i:i + 8192]
            d = (x * x * wa).sum(1)[:, None] - 2 * (x * wa) @ C.T + cc[None, :]
            lab[i:i + 8192] = d.argmin(1)
            dm[i:i + 8192] = d.min(1)
        return lab, dm

    F = X[::max(1, len(X) // 16000)]  # 挪颜色只用一部分像素（隔几个取一个），最后一步全部像素重新归位
    for _ in range(iters):
        lab, dm = assign(C, F)
        if len(C) < 255:  # 八叉树没用满：从离得最远的像素里补
            far = np.argsort(-dm)[:(255 - len(C)) * 3:3]
            C = np.vstack([C, F[far]])
            continue
        n = np.bincount(lab, minlength=len(C)).astype(np.float32)
        S = np.stack([np.bincount(lab, weights=F[:, c], minlength=len(C)) for c in range(4)], 1)
        live = n > 0
        C[live] = S[live] / n[live, None]
    lab, _ = assign(C, X)
    C = np.clip(np.rint(C), 0, 255).astype(np.uint8)
    out = np.full(len(A), len(C), dtype=np.uint8)  # 全透明的像素指向最后一格
    out[vis] = lab
    pal = np.vstack([C, np.zeros((1, 4), dtype=np.uint8)])
    p = Image.fromarray(out.reshape(im.height, im.width), 'P')
    p.putpalette(pal.reshape(-1).tolist(), 'RGBA')
    return p


def pack(src, dst):
    im = Image.open(src)
    im.load()
    im = im.convert('RGBA')
    q = im.quantize(colors=256, method=FASTOCTREE, dither=NO_DITHER)
    q = refine(im, q)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    q.save(dst, optimize=True)


def main():
    rels = sys.argv[1:] or json.load(sys.stdin)
    try:
        with open(INDEX, encoding='utf-8') as f:
            idx = json.load(f)
        if idx.get('version') != VERSION:
            idx = {}
    except Exception:  # noqa: BLE001
        idx = {}
    files = idx.get('files', {})
    out, n_new, n_keep = {}, 0, 0
    for rel in rels:
        rel = rel.replace('\\', '/')
        src = os.path.join(ART, *rel.split('/'))
        dst = os.path.join(CACHE, *rel.split('/'))
        if rel in KEEP or not os.path.isfile(src):
            out[rel] = None
            n_keep += 1
            continue
        h = sha1(src)
        rec = files.get(rel)
        if not (rec and rec.get('sha1') == h and (rec.get('keep') or os.path.isfile(dst))):
            try:
                pack(src, dst)
                keep = os.path.getsize(dst) >= os.path.getsize(src)  # 压完反而更大：用原图
            except Exception as e:  # noqa: BLE001  这一张压不了就用原图，不拖累别的
                sys.stderr.write('pack.py: %s: %s\n' % (rel, e))
                keep = True
            if keep and os.path.isfile(dst):
                os.remove(dst)
            rec = files[rel] = {'sha1': h, 'keep': keep}
            n_new += 1
        out[rel] = None if rec.get('keep') else '.packed/' + rel
        n_keep += 1 if rec.get('keep') else 0
    os.makedirs(CACHE, exist_ok=True)
    with open(INDEX, 'w', encoding='utf-8') as f:
        json.dump({'version': VERSION, 'files': files}, f, ensure_ascii=False, indent=0)
    sys.stderr.write('pack.py: %d images, %d packed now, %d kept as is\n' % (len(rels), n_new, n_keep))
    json.dump(out, sys.stdout)


if __name__ == '__main__':
    main()
