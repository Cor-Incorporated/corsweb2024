---
title: "Recording work with smart glasses"
description: "We’re developing software that reads notes and receipts from photos taken with smart glasses. See what worked in our tests and what we plan to try on the factory floor."
category: "ai-contract"
tags: ["Smart glasses", "Manufacturing", "Inspection records", "Training"]
publishedAt: 2027-01-02
summary: "Each time you need an inspection photo, you take off your oily gloves and reach for your phone. Back at your desk, you go through the photos to write your report. We’re developing software for smart glasses so you can take photos with your gloves on and draft the report from those photos."
isDraft: false
featured: false
lang: "en"
translationSourceHash: "592f709080c03a1acbb33d82a6b58b84e82aed40bf84041d160796b2111c0d11"
translatedAt: "2027-01-01T23:09:25.855Z"
translationModel: "openai-gpt-6"
---

## Finding the line a reader points to

The idea came from a reader with a visual impairment. Could a camera on a pair of glasses pick out the words they pointed to and read them aloud? We built software that locates a fingertip in a photo and selects the line it points to.

In our tests, the phone asked for permission to connect each time we transferred a full-size photo from the glasses. The wearer would still have to keep taking out their phone.

We switched to sending a smaller photo to a nearby phone over Bluetooth. Now the wearer could take a picture with a button on the glasses. But fine print became harder to read. We turned to everyday paperwork to see what the software could make out.

## From a handwritten note to a document

On December 14, 2026, we took three photos of a receipt in an internal test. For each shot, we pressed the button on the back right of the frame twice. All three photos reached the iPhone without the wearer touching the phone.

To save a single line, you check the highlighted text on the iPhone. If the software picked the wrong line, tap the one you want. Only the area you confirm goes to the computer over a cable.

The computer reads the text and adds notes to a file in Google Docs. When the software recognizes a receipt in a photo of the whole page, it enters details such as the date and amount in Google Sheets.

Only the text and the fields extracted from it go to Google. The iPhone keeps a copy of the image. We used private files in a company account for our tests.

We also tested a handwritten note that day. When we photographed the whole page, both lines matched the original. The software misread a single line cropped from a different photo.

## Why a receipt ended up in our notes

The first of our three receipt photos was blurry. The software couldn’t read the second one either, so it skipped both.

In the third photo, the software picked out the date and the total. But the amount was missing from the spreadsheet. We found the receipt text at the bottom of our notes instead.

The software had read the Japanese heading for “receipt” and the honorific after the recipient’s name as a single line. The amount had no “total” label either. Without those clues, the software treated the receipt as a note.

That day, we changed the software to recognize the heading even when the recipient’s details follow it. It also checks for a single amount just below the heading. We tested the same photo again and got the right document type and total.

We still had to fill in the store name by hand. We have yet to test the revised rules on a fresh photo of another receipt. Someone needs to compare the entries with the original before using them.

## Passing on what an inspector noticed

On the factory floor, we want to test whether inspectors can keep their gloves on, take a photo and add a short voice note to draft a report. Our plan is to capture only the moments the wearer chooses with the button, with no continuous video.

Suppose a new inspector spots a scratch on a part and wonders whether to replace it. An experienced colleague might look at the photo and recommend a replacement. What did the colleague see in the scratch? Once the colleague checks the explanation, the team could save it alongside the photo. The next inspector who spots a similar scratch would have a reference for comparison.

We plan to keep inspection records separate from employee performance reviews. We’ll work with the team on the floor to decide who can see the photos and which details to keep for training.
