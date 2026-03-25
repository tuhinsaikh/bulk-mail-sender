from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, BackgroundTasks
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from typing import List
import csv
import io
import json

from fastapi.middleware.cors import CORSMiddleware
from database import engine, Base, get_db
import models, schemas
import uuid
import os
from dotenv import load_dotenv
from email_service import EmailSender

load_dotenv()

send_jobs = {}

def process_email_batch(job_id: str, contacts: list, template: dict, sender_type: str, access_token: str = None):
    send_jobs[job_id]["status"] = "processing"
    print(f"[DEBUG] sender_type={sender_type}, has_token={access_token is not None and len(access_token) > 0}")
    
    if sender_type == "microsoft":
        sender_email = os.getenv("MICROSOFT_EMAIL", "mock@microsoft.com")
        sender_pass = os.getenv("MICROSOFT_PASSWORD", "mockpassword")
    else:
        sender_email = os.getenv("SMTP_EMAIL", "mock@gmail.com")
        sender_pass = os.getenv("SMTP_PASSWORD", "mockpassword")
    
    sender = EmailSender(provider=sender_type, email=sender_email, password=sender_pass, access_token=access_token)
    
    def on_progress(success: bool):
        if success:
            send_jobs[job_id]["sent"] += 1
        else:
            send_jobs[job_id]["failed"] += 1
            
    sender.send_batch(contacts, template, delay_seconds=2, progress_callback=on_progress)
    send_jobs[job_id]["status"] = "completed"

# Create database tables
Base.metadata.create_all(bind=engine)

app = FastAPI(title="Wedding Invitation API")

# Serve uploaded files statically
UPLOADS_DIR = os.path.join(os.path.dirname(__file__), 'uploads')
os.makedirs(UPLOADS_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")

# Add CORS Middleware to allow requests from the Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"message": "API is running"}

# --- Groups ---

@app.post("/groups/", response_model=schemas.GroupOut)
def create_group(group: schemas.GroupCreate, db: Session = Depends(get_db)):
    db_group = models.Group(name=group.name)
    db.add(db_group)
    db.commit()
    db.refresh(db_group)
    return db_group

@app.get("/groups/", response_model=List[schemas.GroupOut])
def read_groups(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return db.query(models.Group).offset(skip).limit(limit).all()

@app.put("/groups/{group_id}", response_model=schemas.GroupOut)
def update_group(group_id: int, group: schemas.GroupCreate, db: Session = Depends(get_db)):
    db_group = db.query(models.Group).filter(models.Group.id == group_id).first()
    if not db_group:
        raise HTTPException(status_code=404, detail="Group not found")
    db_group.name = group.name
    db.commit()
    db.refresh(db_group)
    return db_group

@app.delete("/groups/{group_id}")
def delete_group(group_id: int, db: Session = Depends(get_db)):
    db_group = db.query(models.Group).filter(models.Group.id == group_id).first()
    if not db_group:
        raise HTTPException(status_code=404, detail="Group not found")
    
    # Unlink contacts before deleting group
    db.query(models.Contact).filter(models.Contact.group_id == group_id).update({"group_id": None})
    
    db.delete(db_group)
    db.commit()
    return {"message": "Group deleted"}

# --- Contacts ---

@app.post("/contacts/", response_model=schemas.ContactOut)
def create_contact(contact: schemas.ContactCreate, db: Session = Depends(get_db)):
    db_contact = db.query(models.Contact).filter(models.Contact.email == contact.email).first()
    if db_contact:
        raise HTTPException(status_code=400, detail="Email already registered")
    new_contact = models.Contact(**contact.model_dump())
    db.add(new_contact)
    db.commit()
    db.refresh(new_contact)
    return new_contact

@app.get("/contacts/", response_model=List[schemas.ContactOut])
def read_contacts(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return db.query(models.Contact).offset(skip).limit(limit).all()

@app.put("/contacts/{contact_id}", response_model=schemas.ContactOut)
def update_contact(contact_id: int, contact: schemas.ContactCreate, db: Session = Depends(get_db)):
    db_contact = db.query(models.Contact).filter(models.Contact.id == contact_id).first()
    if not db_contact:
        raise HTTPException(status_code=404, detail="Contact not found")
    
    for key, value in contact.model_dump().items():
        setattr(db_contact, key, value)
    
    db.commit()
    db.refresh(db_contact)
    return db_contact

@app.delete("/contacts/{contact_id}")
def delete_contact(contact_id: int, db: Session = Depends(get_db)):
    db_contact = db.query(models.Contact).filter(models.Contact.id == contact_id).first()
    if not db_contact:
        raise HTTPException(status_code=404, detail="Contact not found")
    db.delete(db_contact)
    db.commit()
    return {"message": "Contact deleted"}

@app.post("/contacts/bulk", response_model=List[schemas.ContactOut])
async def upload_bulk_contacts(file: UploadFile = File(...), db: Session = Depends(get_db)):
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="Only CSV files are allowed")
    
    content = await file.read()
    try:
        decoded = content.decode('utf-8')
    except Exception:
        raise HTTPException(status_code=400, detail="Error parsing CSV. Must be UTF-8 encoded.")
    
    reader = csv.DictReader(io.StringIO(decoded))
    added_contacts = []
    
    # Cache group IDs to prevent excessive DB queries during bulk inserts
    group_cache = {}
    db_groups = db.query(models.Group).all()
    for g in db_groups:
        group_cache[g.name.lower()] = g.id
    
    for row in reader:
        name = row.get("name", "Unknown").strip()
        email = row.get("email", "").strip()
        if not email:
            continue
            
        custom_name = row.get("custom_name", "").strip() or name.split(" ")[0]
        pronoun = row.get("pronoun", "Dear").strip()
        group_name = row.get("group", "").strip()
        
        group_id = None
        if group_name:
            g_lower = group_name.lower()
            if g_lower in group_cache:
                group_id = group_cache[g_lower]
            else:
                db_group = models.Group(name=group_name)
                db.add(db_group)
                db.commit()
                db.refresh(db_group)
                group_cache[g_lower] = db_group.id
                group_id = db_group.id
        
        # Avoid exact duplicates
        db_contact = db.query(models.Contact).filter(models.Contact.email == email).first()
        if not db_contact:
            new_contact = models.Contact(
                name=name,
                email=email,
                custom_name=custom_name,
                pronoun=pronoun,
                group_id=group_id
            )
            db.add(new_contact)
            added_contacts.append(new_contact)
            
    db.commit()
    for contact in added_contacts:
        db.refresh(contact)
        
    return added_contacts



# --- Templates ---

@app.post("/templates/", response_model=schemas.TemplateOut)
def create_template(template: schemas.TemplateCreate, db: Session = Depends(get_db)):
    db_template = models.Template(**template.model_dump())
    db.add(db_template)
    db.commit()
    db.refresh(db_template)
    return db_template

@app.get("/templates/", response_model=List[schemas.TemplateOut])
def read_templates(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return db.query(models.Template).offset(skip).limit(limit).all()

# --- File Uploads ---

@app.post("/upload/")
async def upload_file(file: UploadFile = File(...)):
    """Upload attachment files to backend storage. Returns the filename for referencing."""
    content = await file.read()
    filepath = os.path.join(UPLOADS_DIR, file.filename)
    with open(filepath, 'wb') as f:
        f.write(content)
    return {"filename": file.filename, "url": f"http://localhost:8000/uploads/{file.filename}"}

# --- Send ---

@app.post("/send/")
def send_emails(req: schemas.SendRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    # 1. Verify template exists
    template = db.query(models.Template).filter(models.Template.id == req.template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="Template not found")
        
    # 2. Verify contacts exist
    contacts = db.query(models.Contact).filter(models.Contact.id.in_(req.contact_ids)).all()
    if not contacts:
        raise HTTPException(status_code=400, detail="No valid contacts found for the given IDs")
        
    # 3. Initialize background tracker
    job_id = str(uuid.uuid4())
    send_jobs[job_id] = {
        "job_id": job_id,
        "total": len(contacts),
        "sent": 0,
        "failed": 0,
        "status": "pending"
    }
    
    clean_contacts = [{"email": c.email, "name": c.name, "custom_name": c.custom_name, "pronoun": c.pronoun} for c in contacts]
    
    # Parse attachment filenames from the template
    attachment_filenames = []
    if template.attachments:
        try:
            attachment_filenames = json.loads(template.attachments)
        except Exception:
            pass
    
    clean_template = {"subject": template.subject, "body": template.body, "attachment_filenames": attachment_filenames}
    
    background_tasks.add_task(process_email_batch, job_id, clean_contacts, clean_template, req.sender_type, req.access_token)
    
    return {"job_id": job_id, "message": "Batch email job started successfully"}

@app.get("/send/status/{job_id}")
def get_send_status(job_id: str):
    if job_id not in send_jobs:
        raise HTTPException(status_code=404, detail="Job not found")
    return send_jobs[job_id]
