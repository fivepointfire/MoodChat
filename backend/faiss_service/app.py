from typing import List, Optional

import numpy as np
from fastapi import FastAPI
from pydantic import BaseModel

try:
    import faiss  # type: ignore
except Exception as e:
    faiss = None  # Service will raise on startup if FAISS missing


class InitRequest(BaseModel):
    dimension: int
    metric: str = "cosine"  # or "l2"


class UpsertPoint(BaseModel):
    id: str
    vector: List[float]
    payload: Optional[dict] = None


class UpsertRequest(BaseModel):
    points: List[UpsertPoint]


class RemoveRequest(BaseModel):
    ids: List[str]


class SearchRequest(BaseModel):
    vector: List[float]
    top_k: int = 5


app = FastAPI(title="FAISS Service", version="0.1.0")

index = None
id_to_pos = {}  # str -> int position
pos_to_id = []  # list index -> id
dimension = None
use_inner_product = True


def _ensure_ready():
    if faiss is None:
        raise RuntimeError("faiss is not installed. Install faiss-cpu.")
    if index is None:
        raise RuntimeError("Index not initialized. Call /init first.")


@app.post("/init")
def init(req: InitRequest):
    global index, dimension, use_inner_product, id_to_pos, pos_to_id
    if faiss is None:
        raise RuntimeError("faiss is not installed. Install faiss-cpu.")
    dimension = req.dimension
    metric = req.metric.lower()
    use_inner_product = metric == "cosine"
    if use_inner_product:
        index = faiss.IndexFlatIP(dimension)
    else:
        index = faiss.IndexFlatL2(dimension)
    id_to_pos = {}
    pos_to_id = []
    return {"status": "ok", "dimension": dimension, "metric": metric}


@app.post("/upsert")
def upsert(req: UpsertRequest):
    _ensure_ready()
    global index, id_to_pos, pos_to_id

    # Prepare vectors
    vectors = []
    new_ids = []
    for p in req.points:
        vec = np.array(p.vector, dtype=np.float32)
        if use_inner_product:
            # Normalize for cosine similarity
            norm = np.linalg.norm(vec)
            if norm > 0:
                vec = vec / norm
        vectors.append(vec)
        new_ids.append(p.id)

    if not vectors:
        return {"status": "ok", "added": 0}

    # Remove existing IDs by rebuilding without them (simple approach)
    to_remove = set(new_ids)
    if to_remove & set(id_to_pos.keys()):
        _rebuild_without_ids(list(to_remove))

    arr = np.vstack(vectors)
    index.add(arr)

    start_pos = len(pos_to_id)
    for i, _id in enumerate(new_ids):
        pos = start_pos + i
        id_to_pos[_id] = pos
        pos_to_id.append(_id)

    return {"status": "ok", "added": len(new_ids), "count": index.ntotal}


def _rebuild_without_ids(remove_ids: List[str]):
    global index, id_to_pos, pos_to_id
    keep_mask = [(_id not in remove_ids) for _id in pos_to_id]
    if not any(keep_mask):
        # Reset to empty index
        if use_inner_product:
            new_index = faiss.IndexFlatIP(dimension)
        else:
            new_index = faiss.IndexFlatL2(dimension)
        index = new_index
        id_to_pos.clear()
        pos_to_id = []
        return

    keep_indices = [i for i, keep in enumerate(keep_mask) if keep]
    # Extract existing vectors for kept positions
    xb = faiss.vector_to_array(index.xb).reshape(-1, dimension)
    kept_vectors = xb[keep_indices]

    # Build new index and maps
    if use_inner_product:
        new_index = faiss.IndexFlatIP(dimension)
    else:
        new_index = faiss.IndexFlatL2(dimension)
    new_index.add(kept_vectors)
    index = new_index

    new_pos_to_id = [pos_to_id[i] for i in keep_indices]
    new_id_to_pos = {id_: i for i, id_ in enumerate(new_pos_to_id)}
    pos_to_id = new_pos_to_id
    id_to_pos = new_id_to_pos


@app.post("/remove")
def remove(req: RemoveRequest):
    _ensure_ready()
    _rebuild_without_ids(req.ids)
    return {"status": "ok", "count": 0 if index is None else index.ntotal}


@app.post("/search")
def search(req: SearchRequest):
    _ensure_ready()
    vec = np.array(req.vector, dtype=np.float32)
    if use_inner_product:
        norm = np.linalg.norm(vec)
        if norm > 0:
            vec = vec / norm
    q = vec.reshape(1, -1)

    distances, labels = index.search(q, req.top_k)
    results = []
    for i, lbl in enumerate(labels[0]):
        if lbl == -1:
            continue
        id_ = pos_to_id[lbl]
        score = float(distances[0][i])
        # For cosine with IP, score already in [-1,1]; for L2, it's -distance
        similarity = score if use_inner_product else 1.0 / (1.0 + score)
        results.append({"id": id_, "similarity": similarity})

    return {"results": results}


@app.post("/clear")
def clear():
    _ensure_ready()
    remove(RemoveRequest(ids=list(id_to_pos.keys())))
    return {"status": "ok"}


@app.get("/stats")
def stats():
    return {
        "initialized": index is not None,
        "count": 0 if index is None else int(index.ntotal),
        "dimension": dimension,
        "metric": "cosine" if use_inner_product else "l2",
    }


