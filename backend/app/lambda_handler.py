"""AWS Lambda handler entrypoint for Fog-Mode-2 FastAPI application."""

from mangum import Mangum

from app.api import app

handler = Mangum(app, lifespan="off")
