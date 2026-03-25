from pydantic import BaseModel
from typing import Optional, List

class GroupBase(BaseModel):
    name: str

class GroupCreate(GroupBase):
    pass

class GroupOut(GroupBase):
    id: int
    class Config:
        from_attributes = True

class ContactBase(BaseModel):
    name: str
    email: str
    custom_name: Optional[str] = None
    pronoun: Optional[str] = "Dear"
    group_id: Optional[int] = None

class ContactCreate(ContactBase):
    pass

class ContactOut(ContactBase):
    id: int
    class Config:
        from_attributes = True

class TemplateBase(BaseModel):
    name: str = "Untitled Template"
    subject: str
    body: str
    attachments: Optional[str] = None

class TemplateCreate(TemplateBase):
    pass

class TemplateOut(TemplateBase):
    id: int
    class Config:
        from_attributes = True

from typing import Optional

class SendRequest(BaseModel):
    template_id: int
    contact_ids: List[int]
    sender_type: str
    access_token: Optional[str] = None
