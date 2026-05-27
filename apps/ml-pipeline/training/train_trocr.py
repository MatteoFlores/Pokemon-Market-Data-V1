"""Fine-tune TrOCR on PSA label crops.

TODO:
- Build dataset from PSA label crops + ground-truth cert+grade strings
  (use the old repo's `data/trocr_dataset/` as a starting point if porting).
- Dataset layout: data/trocr_dataset/{train,val,test}/ + labels.{split}.jsonl
  manifest where each line is {"image": "img.jpg", "text": "PSA 10 12345678"}.
- Base model: microsoft/trocr-base-printed (matches old repo's Phase 2.8 baseline).
- Train with HF Trainer or Seq2SeqTrainer; early stopping patience=3.
- Save fine-tuned model to apps/ml-pipeline/models/trocr_psa/.
"""

raise NotImplementedError("TODO: see docstring for training plan")
