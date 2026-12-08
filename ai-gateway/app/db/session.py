from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.settings import DATABASE_URL, DB_CONNECT_TIMEOUT

engine = create_async_engine(DATABASE_URL, pool_pre_ping=True, connect_args={"timeout": DB_CONNECT_TIMEOUT})
SessionLocal = async_sessionmaker(engine, expire_on_commit=False)