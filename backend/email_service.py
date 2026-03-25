import smtplib
from email.message import EmailMessage
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.mime.application import MIMEApplication
from typing import List, Dict, Optional
import os
import time
import requests
import base64

def generate_ics(event_title: str, description: str, start_time: str, end_time: str) -> bytes:
    # Standard basic ICS file generation
    ics_content = f"""BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//WeddingApp//EN
BEGIN:VEVENT
SUMMARY:{event_title}
DESCRIPTION:{description}
DTSTART:{start_time}
DTEND:{end_time}
END:VEVENT
END:VCALENDAR"""
    return ics_content.encode('utf-8')

class EmailSender:
    def __init__(self, provider: str, email: str, password: str, access_token: str = None):
        self.provider = provider
        self.email = email
        self.password = password
        self.access_token = access_token

        if provider == "gmail":
            self.smtp_server = "smtp.gmail.com"
            self.smtp_port = 587
        elif provider == "microsoft":
            self.smtp_server = "smtp.office365.com"
            self.smtp_port = 587
        else:
            raise ValueError(f"Unknown provider: {provider}")

    def send_batch(self, contacts: List[Dict], template: Dict, delay_seconds: int = 3, progress_callback=None):
        # If we have a Graph access token, ALWAYS prefer the Graph API path (no password needed)
        if self.access_token:
            self._send_batch_graph(contacts, template, delay_seconds, progress_callback)
        else:
            self._send_batch_smtp(contacts, template, delay_seconds, progress_callback)
            
    def _send_batch_graph(self, contacts: List[Dict], template: Dict, delay: int, progress_callback):
        headers = {
            "Authorization": f"Bearer {self.access_token}",
            "Content-Type": "application/json"
        }
        
        # Load attachment files once and split into inline images vs regular attachments
        inline_images = []  # Images/GIFs that will be embedded in the HTML body
        regular_attachments = []  # PDFs, docs, etc. that remain as downloadable attachments
        
        image_extensions = {'gif', 'png', 'jpg', 'jpeg', 'webp'}
        attachment_filenames = template.get('attachment_filenames', [])
        uploads_dir = os.path.join(os.path.dirname(__file__), 'uploads')
        
        for idx, fname in enumerate(attachment_filenames):
            fpath = os.path.join(uploads_dir, fname)
            if os.path.exists(fpath):
                with open(fpath, 'rb') as f:
                    file_bytes = f.read()
                ext = fname.rsplit('.', 1)[-1].lower()
                ct_map = {'pdf': 'application/pdf', 'gif': 'image/gif', 'png': 'image/png', 'jpg': 'image/jpeg', 'jpeg': 'image/jpeg', 'webp': 'image/webp', 'mp4': 'video/mp4', 'ics': 'text/calendar'}
                content_type = ct_map.get(ext, 'application/octet-stream')
                content_b64 = base64.b64encode(file_bytes).decode('utf-8')
                cid = f"inline_image_{idx}"
                
                if ext in image_extensions:
                    inline_images.append({
                        "@odata.type": "#microsoft.graph.fileAttachment",
                        "name": fname,
                        "contentType": content_type,
                        "contentBytes": content_b64,
                        "contentId": cid,
                        "isInline": True
                    })
                else:
                    regular_attachments.append({
                        "@odata.type": "#microsoft.graph.fileAttachment",
                        "name": fname,
                        "contentType": content_type,
                        "contentBytes": content_b64
                    })
        
        for contact in contacts:
            try:
                subject = template['subject'].replace('{{name}}', contact.get('name', ''))
                subject = subject.replace('{{custom_name}}', contact.get('custom_name') or contact.get('name', ''))
                subject = subject.replace('{{pronoun}}', contact.get('pronoun', ''))
                
                body = template['body'].replace('{{name}}', contact.get('name', ''))
                body = body.replace('{{custom_name}}', contact.get('custom_name') or contact.get('name', ''))
                body = body.replace('{{pronoun}}', contact.get('pronoun', ''))
                # Convert plain text newlines to HTML line breaks
                body = body.replace('\n', '<br>')
                
                # Append inline images at the bottom of the email body
                for img in inline_images:
                    body += f'<br><br><img src="cid:{img["contentId"]}" alt="{img["name"]}" style="max-width:100%;"/>'
                
                all_attachments = inline_images + regular_attachments
                
                payload = {
                    "message": {
                        "subject": subject,
                        "body": {
                            "contentType": "HTML",
                            "content": body
                        },
                        "toRecipients": [
                            {"emailAddress": {"address": contact['email']}}
                        ]
                    }
                }
                
                if all_attachments:
                    payload["message"]["attachments"] = all_attachments
                    
                resp = requests.post("https://graph.microsoft.com/v1.0/me/sendMail", headers=headers, json=payload)
                if resp.status_code in (200, 202):
                    print(f"Graph Sent email to {contact['email']}")
                    if progress_callback: progress_callback(True)
                else:
                    print(f"Graph Error: {resp.text}")
                    if progress_callback: progress_callback(False)
            except Exception as e:
                print(f"Failed sending Graph to {contact['email']}: {e}")
                if progress_callback: progress_callback(False)
            time.sleep(delay)

    def _send_batch_smtp(self, contacts: List[Dict], template: Dict, delay_seconds: int = 3, progress_callback=None):
        # We login once and send all emails using the same connection
        try:
            with smtplib.SMTP(self.smtp_server, self.smtp_port) as server:
                server.starttls()
                server.login(self.email, self.password)

                for contact in contacts:
                    try:
                        msg = MIMEMultipart()
                        msg['From'] = self.email
                        msg['To'] = contact['email']
                        
                        # Replace placeholders
                        subject = template['subject'].replace('{{name}}', contact.get('name', ''))
                        subject = subject.replace('{{custom_name}}', contact.get('custom_name') or contact.get('name', ''))
                        subject = subject.replace('{{pronoun}}', contact.get('pronoun', ''))
                        
                        body = template['body'].replace('{{name}}', contact.get('name', ''))
                        body = body.replace('{{custom_name}}', contact.get('custom_name') or contact.get('name', ''))
                        body = body.replace('{{pronoun}}', contact.get('pronoun', ''))
                        # Convert plain text newlines to HTML line breaks
                        body = body.replace('\n', '<br>')

                        msg['Subject'] = subject
                        msg.attach(MIMEText(body, 'html')) # Can also be plain text

                        # Attach ICS if requested
                        if template.get('include_calendar'):
                            ics = generate_ics(
                                "Wedding Celebration", 
                                "Join us for our wedding", 
                                "20261201T100000Z", 
                                "20261201T200000Z"
                            )
                            part = MIMEApplication(ics, Name="event.ics")
                            part['Content-Disposition'] = 'attachment; filename="event.ics"'
                            msg.attach(part)

                        # Send
                        server.send_message(msg)
                        print(f"Sent email to {contact['email']}")
                        if progress_callback:
                            progress_callback(True)
                            
                    except Exception as e:
                        print(f"Failed sending to {contact['email']}: {e}")
                        if progress_callback:
                            progress_callback(False)
                            
                    # Delay to prevent spam flags 
                    time.sleep(delay_seconds)
                    
        except Exception as e:
            print(f"CRITICAL SMTP ERROR: Failed to log into {self.smtp_server}: {e}")
            # Mark all remaining contacts as failed
            if progress_callback:
                 for _ in contacts:
                      progress_callback(False)
