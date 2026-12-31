import io
import uuid

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError
from fastapi import APIRouter, HTTPException, Response, UploadFile
from PIL import Image, UnidentifiedImageError
from sqlalchemy import update
from starlette.concurrency import run_in_threadpool

from app import db as d
from app.auth import DB, UID, check
from app.catalog import owned

api = APIRouter()
cfg = d.cfg


def client():
    check(
        cfg.storage_endpoint and cfg.storage_key and cfg.storage_secret,
        "Storage disabled",
        503,
    )
    return boto3.client(
        "s3",
        endpoint_url=cfg.storage_endpoint,
        aws_access_key_id=cfg.storage_key,
        aws_secret_access_key=cfg.storage_secret,
        region_name=cfg.region,
        config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
    )


def upload(data, key):
    try:
        with Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as img:
            check(img.width * img.height <= 16000000, "Too many pixels", 413)
            img.thumbnail((1500, 1500))
            out = io.BytesIO()
            img.convert("RGBA").save(out, "WEBP", quality=88)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(422, "Unsupported image") from exc
    storage = client()
    if d.local:
        try:
            storage.head_bucket(Bucket=cfg.bucket)
        except ClientError as e:
            if e.response["ResponseMetadata"]["HTTPStatusCode"] != 404:
                raise
            storage.create_bucket(Bucket=cfg.bucket)
    storage.put_object(
        Bucket=cfg.bucket, Key=key, Body=out.getvalue(), ContentType="image/webp"
    )


@api.post("/products/{id}/images")
async def photo(id: int, file: UploadFile, s: DB, uid: UID):
    await owned(s, uid, id)
    data = await file.read(5000001)
    check(len(data) <= 5000000, "File too large", 413)
    key = str(uuid.uuid4())
    await run_in_threadpool(upload, data, key)
    url = "/api/v1/media/" + key
    await d.add(s, d.images, product=id, url=url)
    await s.execute(update(d.products).filter_by(id=id).values(status="pending"))
    return {"url": url}


@api.get("/media/{key}")
def download(key: uuid.UUID):
    try:
        return Response(
            client().get_object(Bucket=cfg.bucket, Key=str(key))["Body"].read(),
            media_type="image/webp",
            headers={"Cache-Control": "public,max-age=86400"},
        )
    except ClientError as e:
        raise HTTPException(404, "Missing image") from e
