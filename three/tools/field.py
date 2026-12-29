"""Magnetic field of the transducer, for assets/field.bin (needs numpy and scipy).

Axisymmetric magnetostatics on a grid, solved for the flux function psi = r * A_phi.
Contours of psi are field lines. The magnet and the coil are solved separately; the
materials are linear, so the two fields add. Materials as in Extended Data Fig. 3: magnet
Br = 1 T, pointing up; iron-cobalt far from saturation; diaphragm, relative permeability 1.04.
"""
import sys
import numpy as np
import scipy.sparse as sp
from scipy.sparse.linalg import splu

MU0 = 4e-7 * np.pi
H = 0.05                                   # mm
R, Z0, Z1 = 24.0, -20.0, 28.0              # solved region; psi = 0 on its border
TRAVEL = 2.1
nr, nz = round(R / H), round((Z1 - Z0) / H)
rc = (np.arange(nr) + 0.5) * H             # cell centres
zc = Z0 + (np.arange(nz) + 0.5) * H
RC, ZC = np.meshgrid(rc, zc, indexing='ij')
box = lambda r0, r1, z0, z1: (RC > r0) & (RC < r1) & (ZC > z0) & (ZC < z1)
COIL = box(2.4, 3.02, 0.56, 3.42)


def solve(x):
    up = TRAVEL - x
    mu = np.ones((nr, nz))
    iron = (box(0.97, 4.1, 0, 0.53) | box(0.97, 2.15, 0.53, 1.34) | box(3.1, 3.65, 0.53, 3.67)
            | box(0.835, 2.05, 1.62 + up, 3.7 + up))
    mu[iron] = 3000
    mu[box(0, 2.8, 6.86, 7.2) | box(2.8, 3.1, 4.4, 6.86)] = 1.04
    k = 1 / (MU0 * mu * RC * 1e-3)         # reluctivity / r, per cell
    # Bilinear nodes would do as well; here psi lives on the nodes and k on the cells.
    n = (nr + 1) * (nz + 1)
    node = np.arange(n).reshape(nr + 1, nz + 1)
    rows, cols, vals = [], [], []

    def link(a, b, w):
        rows.extend([a, b, a, b]); cols.extend([a, b, b, a]); vals.extend([w, w, -w, -w])

    kr = np.zeros((nr, nz + 1)); kr[:, :-1] += k / 2; kr[:, 1:] += k / 2
    kz = np.zeros((nr + 1, nz)); kz[:-1, :] += k / 2; kz[1:, :] += k / 2
    link(node[:-1, :].ravel(), node[1:, :].ravel(), kr.ravel())
    link(node[:, :-1].ravel(), node[:, 1:].ravel(), kz.ravel())
    A = sp.csc_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(n, n))
    # Magnet, magnetised upwards: a sheet of current around its edge.
    f = np.zeros((nr + 1, nz + 1))
    ir = round(2.05 / H)
    zn = Z0 + np.arange(nz + 1) * H
    m = (zn > 3.7 + up - 1e-6) & (zn < 4.72 + up + 1e-6)
    f[ir, m] = (1.0 / MU0) * 1.02e-3 / m.sum()
    # Coil: one ampere-turn, spread over its section.
    g = np.zeros((nr + 1, nz + 1))
    c = COIL / COIL.sum() / 4
    g[:-1, :-1] += c; g[1:, :-1] += c; g[:-1, 1:] += c; g[1:, 1:] += c
    inner = node[1:-1, 1:-1].ravel()
    lu = splu(A[inner][:, inner])
    out = []
    for b in (f, g):
        psi = np.zeros(n)
        psi[inner] = lu.solve(b.ravel()[inner])
        out.append(psi.reshape(nr + 1, nz + 1))
    link_coil = lambda p: 2 * np.pi * (p * g).sum()          # flux through one turn, Wb
    return out[0], out[1], link_coil(out[0]), link_coil(out[1])


def field(psi, r, z):
    i, j = round(r / H), round((z - Z0) / H)
    s = (H * 1e-3) * (r * 1e-3)
    return -(psi[i, j + 1] - psi[i, j - 1]) / 2 / s, (psi[i + 1, j] - psi[i - 1, j]) / 2 / s


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    xs = np.linspace(0, TRAVEL, 11)
    with ProcessPoolExecutor(4) as ex:
        res = list(ex.map(solve, xs))
    lm = np.array([r[2] for r in res]); 
    print('magnet flux through a turn, uWb', np.round(lm * 1e6, 2))
    # Ampere-turns that reproduce the coil's share of the energy curves in Fig. 2b (0.110 mJ).
    NI = 0.110e-3 / (lm[-1] - lm[0])
    print('ampere-turns at 200 mA:', round(NI, 1), 'turns:', round(NI / 0.2))
    for name, i in (('compressed', -1), ('relaxed', 0)):
        up = TRAVEL - xs[i]
        for sign in (0, 1, -1):
            p = res[i][0] + sign * NI * res[i][1]
            print(name, 'coil', sign, 'B (r,z) T: magnet', np.round(field(p, 1.0, 4.2 + up), 2), 'armature', np.round(field(p, 1.4, 2.6 + up), 2),
                  'core', np.round(field(p, 1.5, 0.9), 2), 'base', np.round(field(p, 2.6, 0.25), 2), 'sleeve', np.round(field(p, 3.4, 2), 2))
        p2 = res[i][0] + 2 * NI * res[i][1]
        print('  stray |B| at 6.6 mm, 400 mA, mT:', round(1e3 * float(np.hypot(*field(p2, 6.6, 0.0))), 1))
    # Keep every third node of the part that is shown.
    S, r1, z0, z1 = 3, 9.0, -4.05, 11.1
    j0 = round((z0 - Z0) / H); a, b = round(r1 / H / S) + 1, round((z1 - z0) / H / S) + 1
    cut = lambda p: p[0:a * S:S, j0:j0 + b * S:S]
    M = np.stack([cut(r[0]) for r in res]); C = np.stack([cut(r[1]) for r in res]) * NI
    print('grid', M.shape, 'max psi', M.max(), C.max(), 'min', M.min(), C.min())
    head = np.array([a, b, len(xs)], '<u4').tobytes() + np.array([S * H, z0, TRAVEL, abs(M).max() * 1e9, abs(C).max() * 1e9], '<f4').tobytes()
    q = lambda v: np.round(v / abs(v).max() * 32767).astype('<i2').tobytes()
    open(sys.argv[1], 'wb').write(head + q(M) + q(C))
