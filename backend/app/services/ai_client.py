# Unified AI client abstraction — supports OpenAI and Anthropic providers

import json
import logging
from typing import Optional, Any

from fastapi import HTTPException

from app.config import get_settings, get_active_api_key, get_active_model, is_ai_available, is_real_key

logger = logging.getLogger("client_portal")


def require_ai():
    """Raise 503 if no AI provider is configured."""
    if not is_ai_available():
        raise HTTPException(
            status_code=503,
            detail="No AI provider configured. An admin can set this up in the Admin Panel → AI Configuration.",
        )


def get_openai_client():
    """Return an AsyncOpenAI client."""
    from openai import AsyncOpenAI
    settings = get_settings()
    if not is_real_key(settings.openai_api_key):
        raise HTTPException(status_code=503, detail="OpenAI API key not configured. Set it in Admin Panel → AI Configuration.")
    return AsyncOpenAI(api_key=settings.openai_api_key)


def get_anthropic_client():
    """Return an AsyncAnthropic client."""
    from anthropic import AsyncAnthropic
    settings = get_settings()
    if not is_real_key(settings.anthropic_api_key):
        raise HTTPException(status_code=503, detail="Anthropic API key not configured. Set it in Admin Panel → AI Configuration.")
    return AsyncAnthropic(api_key=settings.anthropic_api_key)


async def chat_completion(
    messages: list[dict],
    temperature: float = 0.0,
    response_format: Optional[Any] = None,
) -> str:
    """
    Send a chat completion request to the active AI provider.
    
    For OpenAI: uses response_format if provided (structured output).
    For Anthropic: uses JSON prompting as fallback for structured output.
    
    Returns the text content of the response.
    """
    require_ai()
    settings = get_settings()

    if settings.ai_provider == "anthropic":
        return await _anthropic_chat(messages, temperature, response_format)
    else:
        return await _openai_chat(messages, temperature, response_format)


async def chat_completion_parsed(
    messages: list[dict],
    temperature: float = 0.0,
    response_format: Optional[Any] = None,
):
    """
    Send a chat completion and return a parsed Pydantic model (structured output).
    
    For OpenAI: uses beta.chat.completions.parse with response_format.
    For Anthropic: uses JSON prompting + manual parsing.
    """
    require_ai()
    settings = get_settings()

    if settings.ai_provider == "anthropic":
        return await _anthropic_chat_parsed(messages, temperature, response_format)
    else:
        return await _openai_chat_parsed(messages, temperature, response_format)


# ── OpenAI implementations ──────────────────────────────────────────

async def _openai_chat(messages, temperature, response_format):
    client = get_openai_client()
    settings = get_settings()
    
    kwargs = {
        "model": settings.openai_model,
        "messages": messages,
        "temperature": temperature,
    }
    
    response = await client.chat.completions.create(**kwargs)
    return response.choices[0].message.content


async def _openai_chat_parsed(messages, temperature, response_format):
    client = get_openai_client()
    settings = get_settings()
    
    response = await client.beta.chat.completions.parse(
        model=settings.openai_model,
        messages=messages,
        temperature=temperature,
        response_format=response_format,
    )
    data = response.choices[0].message.parsed
    if not data:
        raise ValueError("OpenAI failed to return structured data.")
    return data


# ── Anthropic implementations ───────────────────────────────────────

def _convert_messages_for_anthropic(messages: list[dict]) -> tuple[str, list[dict]]:
    """
    Convert OpenAI-style messages to Anthropic format.
    Extracts system message separately (Anthropic uses a top-level system param).
    Handles multimodal content (images, files → images for Anthropic).
    """
    system_text = ""
    anthropic_messages = []

    for msg in messages:
        role = msg["role"]
        content = msg["content"]

        if role == "system":
            system_text = content if isinstance(content, str) else str(content)
            continue

        if isinstance(content, str):
            anthropic_messages.append({"role": role, "content": content})
        elif isinstance(content, list):
            # Convert OpenAI multimodal content blocks to Anthropic format
            blocks = []
            for block in content:
                if block.get("type") == "text":
                    blocks.append({"type": "text", "text": block["text"]})
                elif block.get("type") == "image_url":
                    url = block["image_url"]["url"]
                    if url.startswith("data:"):
                        # Parse data URI: data:image/jpeg;base64,<data>
                        header, b64data = url.split(",", 1)
                        media_type = header.split(":")[1].split(";")[0]
                        blocks.append({
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": media_type,
                                "data": b64data,
                            },
                        })
                    else:
                        blocks.append({
                            "type": "image",
                            "source": {"type": "url", "url": url},
                        })
                elif block.get("type") == "file":
                    # OpenAI file block → convert to Anthropic document
                    file_data = block.get("file", {})
                    data_uri = file_data.get("file_data", "")
                    if data_uri.startswith("data:"):
                        header, b64data = data_uri.split(",", 1)
                        media_type = header.split(":")[1].split(";")[0]
                        blocks.append({
                            "type": "document",
                            "source": {
                                "type": "base64",
                                "media_type": media_type,
                                "data": b64data,
                            },
                        })
                else:
                    blocks.append({"type": "text", "text": str(block)})
            anthropic_messages.append({"role": role, "content": blocks})

    return system_text, anthropic_messages


async def _anthropic_chat(messages, temperature, response_format):
    client = get_anthropic_client()
    settings = get_settings()
    system_text, anthropic_messages = _convert_messages_for_anthropic(messages)

    kwargs = {
        "model": settings.anthropic_model,
        "max_tokens": 4096,
        "messages": anthropic_messages,
        "temperature": temperature,
    }
    if system_text:
        kwargs["system"] = system_text

    response = await client.messages.create(**kwargs)

    # Extract text from content blocks
    text_parts = []
    for block in response.content:
        if hasattr(block, "text"):
            text_parts.append(block.text)
    return "\n".join(text_parts)


async def _anthropic_chat_parsed(messages, temperature, response_format):
    """
    For structured output with Anthropic, we append JSON schema instructions
    to the system prompt and parse the response manually.
    """
    if response_format is None:
        raise ValueError("response_format is required for parsed completions")

    # Get the JSON schema from the Pydantic model
    schema = response_format.model_json_schema()
    schema_str = json.dumps(schema, indent=2)

    # Inject JSON schema instructions into the system message
    json_instruction = (
        f"\n\nYou MUST respond with valid JSON that matches this exact schema:\n"
        f"```json\n{schema_str}\n```\n"
        f"Return ONLY the JSON object, no other text before or after it."
    )

    # Modify the system message
    modified_messages = []
    system_modified = False
    for msg in messages:
        if msg["role"] == "system" and not system_modified:
            content = msg["content"] if isinstance(msg["content"], str) else str(msg["content"])
            modified_messages.append({"role": "system", "content": content + json_instruction})
            system_modified = True
        else:
            modified_messages.append(msg)

    if not system_modified:
        modified_messages.insert(0, {"role": "system", "content": json_instruction})

    raw_text = await _anthropic_chat(modified_messages, temperature, None)

    # Extract JSON from the response
    try:
        # Try to find JSON in the response
        text = raw_text.strip()
        # Remove markdown code fence if present
        if text.startswith("```"):
            lines = text.split("\n")
            lines = lines[1:]  # Remove opening ```json
            if lines and lines[-1].strip() == "```":
                lines = lines[:-1]
            text = "\n".join(lines)

        parsed = json.loads(text)
        return response_format.model_validate(parsed)
    except (json.JSONDecodeError, Exception) as e:
        logger.error(f"Failed to parse Anthropic structured response: {e}\nRaw: {raw_text[:500]}")
        raise ValueError(f"Failed to parse structured response from Anthropic: {e}")
