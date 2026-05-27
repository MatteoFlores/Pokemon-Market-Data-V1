"""Train YOLO model 2 — classifies grader (PSA / BGS / CGC / Other) from a label crop.

TODO:
- Use the label crops produced by model 1 as the dataset.
- Dataset layout: data/yolo_grader/{train,val,test}/{PSA,BGS,CGC,Other}/*.jpg
  (YOLO classification mode uses one directory per class)
- YAML config or just `data=path/to/dir` (Ultralytics auto-detects classification layout).
- Train: `YOLO('yolo11n-cls.pt').train(data=..., epochs=..., batch=..., imgsz=224)`
- Save best.pt to apps/ml-pipeline/models/grader_classifier.pt
"""

raise NotImplementedError("TODO: see docstring for training plan")
