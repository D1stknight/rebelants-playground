# The Queen, sculpted in code

`q.cpp` holds her as distance fields, part by part (head, body, cape, right arm with the fist round the staff, left arm, staff).

1. `g++ -O3 -march=native -ffast-math -pthread q.cpp -o q && ./q 1 all` (needs python3 with scikit-image for `mc.py`)
2. `python3 join.py` puts the parts into one file
3. `node pack.mjs` makes them light and writes `public/shuffle3d/queen.glb` and `queen_lite.glb`

`./q 1 head,body` makes only the named parts again. The paths in `join.py` and `pack.mjs` are those of the session she was made in.
