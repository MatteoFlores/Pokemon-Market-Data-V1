"""Train YOLO model 1 — detects grading label region inside listing images.

TODO:
- Build dataset from data/images/{shard}/{itemId}/{n}.jpg with bbox annotations
  (use LabelImg or CVAT to draw boxes around the colored bar at the top of the slab).
- Dataset layout: data/yolo_label_detector/{train,val,test}/{images,labels}/
- YAML config: data/yolo_label_detector/dataset.yaml with `nc: 1` (single class: label)
- Train: `YOLO('yolo11n.pt').train(data=..., epochs=..., batch=..., imgsz=640)`
- Save best.pt to apps/ml-pipeline/models/label_detector.pt
"""

raise NotImplementedError("TODO: see docstring for training plan")
