from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    openai_api_key: str = ""
    gemini_api_key: str = ""
    anthropic_api_key: str = ""
    chroma_persist_dir: str = "./chroma_data"
    chunk_size: int = 300
    chunk_overlap: int = 50
    dense_top_k: int = 15
    sparse_top_k: int = 15
    final_top_k: int = 5

    class Config:
        env_file = ".env"


settings = Settings()
